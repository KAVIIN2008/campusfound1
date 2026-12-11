import 'dotenv/config'
import { defineAgent, cli, ServerOptions, llm, voice } from '@livekit/agents'
import * as google from '@livekit/agents-plugin-google'
import { z } from 'zod'

const listing = z.enum(['lost', 'found'])
const noArgs = z.object({})
const pages = z.enum(['home', 'lost items', 'found items', 'matched items', 'my reports', 'claimed items', 'my claims', 'profile'])

export default defineAgent({
  entry: async ctx => {
    await ctx.connect()
    const participant = await ctx.waitForParticipant()
    console.info('[Gaira Live] Browser connected. Starting the Gemini audio session.')

    function action(type, description, parameters) {
      return llm.tool({
        description,
        parameters,
        execute: async args => {
          try {
            return await ctx.room.localParticipant.performRpc({
              destinationIdentity: participant.identity,
              method: 'campusfind.action',
              payload: JSON.stringify({ ...args, type }),
              responseTimeout: 8500,
            })
          } catch {
            return 'The website did not acknowledge this action. Ask the user to check the website before retrying.'
          }
        },
      })
    }

    const agent = new voice.Agent({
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
        search_items: action('search', 'Search the lost or found listing with a short item keyword. Check results before picking one.', z.object({ target: listing, query: z.string().min(1).max(100) })),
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
    const session = new voice.AgentSession({
      llm: new google.beta.realtime.RealtimeModel({
        ...(process.env.GAIRA_LIVE_MODEL ? { model: process.env.GAIRA_LIVE_MODEL } : {}),
        voice: 'Puck',
      }),
    })
    session.on(voice.AgentSessionEventTypes.UserInputTranscribed, event => {
      if (event.isFinal) console.info('[Gaira Live] Gemini transcribed a microphone turn.')
    })
    session.on(voice.AgentSessionEventTypes.Error, event => {
      const code = event.error?.statusCode ?? event.error?.code
      console.error('[Gaira Live] Audio/model session error.', { code, recoverable: event.error?.recoverable })
    })
    await session.start({ agent, room: ctx.room })
    console.info('[Gaira Live] Audio session started. Requesting a greeting.')
    session.generateReply({ instructions: 'Say exactly: Gaira is ready. How can I help?' })
  },
})

if (process.argv[1] === import.meta.filename) {
  cli.runApp(new ServerOptions({ agent: import.meta.filename, agentName: 'campusfind-gaira' }))
}
