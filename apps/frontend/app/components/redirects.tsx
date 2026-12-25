import "./redirects.css"

// fancy redirect buttons to site features
export default function Redirects() {
  return (
    <div className="redirects">
      <h1>some other features available here!</h1>
      <div className="links">
        <a className="hover-fill" href="/gallery">
          <p>gallery</p>
          <p>my shitposts</p>
        </a>
        <a className="hover-fill" href="/articles">
          <p>articles</p>
          <p>my own articles</p>
        </a>
        <a className="hover-fill" href="/qns">
          <p>questionnaires</p>
          <p>my tests &amp; surveys</p>
        </a>
      </div>
    </div>
  )
}
