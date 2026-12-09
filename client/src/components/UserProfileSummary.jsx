function UserProfileSummary({ user }) {
  return (
    <div className="user-profile-summary" aria-label="Signed-in user profile">
      <strong className="user-profile-name">{user.fullName}</strong>
      <a className="user-profile-email" href={`mailto:${user.email}`}>
        {user.email}
      </a>
      <span className="user-role-badge" data-role={user.role}>
        {user.role === 'FACULTY' ? 'Faculty (self-reported)' : user.role}
      </span>
    </div>
  )
}

export default UserProfileSummary
