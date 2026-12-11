import { fileURLToPath, pathToFileURL } from 'node:url'
import { config } from 'dotenv'
import { AudioStream, RoomEvent, TrackSource } from '@livekit/rtc-node'
import { defineAgent, cli, ServerOptions, llm, voice } from '@livekit/agents'
import * as google from '@livekit/agents-plugin-google'
import { z } from 'zod'

const envFile = fileURLToPath(new URL('../../.env', import.meta.url))
const diagnosticTopic = 'campusfind.gaira.status'
const configuredModel = () => process.env.GAIRA_LIVE_MODEL?.trim()

function providerFailure(error) {
  const code = error?.statusCode ?? error?.status ?? error?.code
  const detail = [error?.message, error?.body?.reason, error?.cause?.message].join(' ')
  if (code === 429 || /quota|resource.exhausted|rate.limit|too many requests/i.test(detail)) return 'quota'
  if ([401, 403].includes(code) || /unauthenticated|permission.denied|api.key|not authori[sz]ed/i.test(detail)) return 'auth'
  if ([400, 404].includes(code) || /model|not supported/i.test(detail)) return 'model'
  return 'connection'
}

const listing = z.enum(['lost', 'found'])
const noArgs = z.object({})
const pages = z.enum(['home', 'lost items', 'found items', 'matched items', 'my reports', 'claimed items', 'my claims', 'profile'])

export default defineAgent({
  entry: async ctx => {
    console.info('[Gaira Live] Job received.')
    let microphoneReader
    const onMicrophone = (track, publication, owner) => {
      if (!owner.identity.startsWith('guest-') || publication.source !== TrackSource.SOURCE_MICROPHONE) return
      ctx.room.off(RoomEvent.TrackSubscribed, onMicrophone)
      console.info('[Gaira Live] Subscribed to browser microphone.')
      microphoneReader = new AudioStream(track).getReader()
      void microphoneReader.read().then(({ done }) => {
        if (!done) console.info('[Gaira Live] First microphone frame received.')
      }).catch(() => {}).finally(() => microphoneReader.cancel().catch(() => {}))
    }
    ctx.room.on(RoomEvent.TrackSubscribed, onMicrophone)
    ctx.addShutdownCallback(async () => {
      ctx.room.off(RoomEvent.TrackSubscribed, onMicrophone)
      await microphoneReader?.cancel().catch(() => {})
    })
    await ctx.connect()
    const participant = await ctx.waitForParticipant()
    console.info('[Gaira Live] Worker joined room', ctx.room.name)

    const report = status => ctx.room.localParticipant.publishData(
      new TextEncoder().encode(status),
      { topic: diagnosticTopic, reliable: true, destination_identities: [participant.identity] },
    ).catch(() => {})

    let failed = false
    async function fail(error, fallback) {
      if (failed) return
      failed = true
      const reason = fallback ?? providerFailure(error)
      console.error(`[Gaira Live] Gemini failure: ${reason}`)
      await report(`gemini-${reason}`)
    }

    function action(type, description, parameters) {
      return llm.tool({
        description,
        parameters,
        execute: async args => {
          try {
            const result = await ctx.room.localParticipant.performRpc({
              destinationIdentity: participant.identity,
              method: 'campusfind.action',
              payload: JSON.stringify({ ...args, type }),
              responseTimeout: 8500,
            })
            console.info(`[Gaira Live] Website acknowledged: ${type}`)
            return result
          } catch {
            console.warn(`[Gaira Live] Website RPC failed: ${type}`)
            return 'The website did not acknowledge this action. Ask the user to check the website before retrying.'
          }
        },
      })
    }

    class GairaAgent extends voice.Agent {
      async realtimeAudioOutputNode(audio, settings) {
        const output = await super.realtimeAudioOutputNode(audio, settings)
        return output?.pipeThrough(new TransformStream({
          transform(frame, controller) {
            if (!firstOutput) {
              firstOutput = true
              console.info('[Gaira Live] First Gemini audio frame generated.')
              void report('gemini-audio')
            }
            controller.enqueue(frame)
          },
        })) ?? null
      }
    }
    let firstOutput = false
    const agent = new GairaAgent({
      instructions: [
        'You are Gaira, the CampusFind voice assistant. Speak conversationally in the user’s language.',
        'For multi-step tasks, call the available tools one at a time and use each actual result before the next action.',
        'Ask a short follow-up if information is ambiguous or missing. Never invent results, report details, dates or ownership proof.',
        'To draft a report, open the report and then set each detail separately. Ask for any missing inputs and direct the user to review the form.',
        'Claims start from an open found item. Tell the user to enter private proof themselves.',
        'You cannot log in, sign up, log out, submit, approve, delete, or navigate to other websites. Users confirm submissions in the website.',
        'Never ask for a password, one-time code, student identifier, or sensitive ownership evidence. Keep audio replies brief.',
      ].join(' '),
      tools: {
        open_page: action('navigate', 'Open an existing CampusFind page.', z.object({ target: pages })),
        search_items: action('search', 'Search the lost or found listing with a short singular item keyword, for example wallet. Check results before picking one.', z.object({ target: listing, query: z.string().min(1).max(100) })),
        list_results: action('listResults', 'Read currently displayed public results by position.', noArgs),
        open_result: action('result', 'Open a numbered result in the current listing.', z.object({ index: z.number().int().min(1).max(12) })),
        open_report: action('report', 'Open an unsaved lost or found report draft.', z.object({ target: listing, name: z.string().min(1).max(100) })),
        set_report_field: action('fill', 'Set one field in the open report draft. Dates use YYYY-MM-DDTHH:MM. Do not provide private data.', z.object({
          field: z.enum(['name', 'category', 'description', 'location', 'date']),
          value: z.string().max(320),
        })),
        check_draft: action('review', 'Check which required report fields remain missing.', noArgs),
        close_result: action('closeResult', 'Close the currently open item result. Does not discard a report draft.', noArgs),
      },
    })
    try {
      if (!process.env.GOOGLE_API_KEY?.trim()) {
        await fail(null, 'auth')
        return
      }
      const override = configuredModel()
      if (override && !/^(?:models\/)?gemini-[a-z0-9.-]+$/i.test(override)) {
        await fail(null, 'model')
        return
      }
      const model = new google.beta.realtime.RealtimeModel({
        ...(override ? { model: override } : {}),
        vertexai: false,
        voice: 'Puck',
      })
      console.info('[Gaira Live] Gemini Developer API model', model.model, override ? '(explicit)' : '(plugin default)')
      const session = new voice.AgentSession({ llm: model })
      session.on(voice.AgentSessionEventTypes.UserInputTranscribed, event => {
        if (event.isFinal) console.info('[Gaira Live] Gemini transcribed a microphone turn.')
      })
      session.on(voice.AgentSessionEventTypes.Error, ({ error }) => {
        if (!error.recoverable) void fail(error.error)
      })
      await session.start({ agent, room: ctx.room, inputOptions: { participantIdentity: participant.identity }, record: false })
      console.info('[Gaira Live] Audio pipeline started. Requesting greeting.')
      await session.generateReply({ instructions: 'Say exactly: Gaira is ready. How can I help?', allowInterruptions: false }).waitForPlayout()
    } catch (error) {
      await fail(error)
    }
  },
})

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const loaded = !config({ path: envFile }).error
  if (['start', 'dev', 'connect'].includes(process.argv[2])) {
    const keys = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'GOOGLE_API_KEY']
    const status = keys.map(key => `${key}=${process.env[key]?.trim() ? 'set' : 'missing'}`).join(' ')
    console.info(`[Gaira Live] server/.env ${loaded ? 'loaded' : 'missing or unreadable'}. ${status} GAIRA_LIVE_MODEL=${configuredModel() ? 'explicit' : 'plugin default'}`)
  }
  cli.runApp(new ServerOptions({ agent: import.meta.filename, agentName: 'campusfind-gaira' }))
}
