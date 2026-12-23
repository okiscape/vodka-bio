import { GIT_COMMIT } from "../../lib/git-commit"
import "./footer.css"

function shortCommit(hash: string) {
  if (!hash || hash === "unknown") return "[none]"
  return hash.slice(0, 7)
}

export default async function Footer() {
  const api = process.env.API_BASEURL ?? ""
  let backendCommit = "[none]"
  let email = ""
  try {
    const [statusRes, infoRes] = await Promise.all([
      fetch(`${api}/status`, { next: { revalidate: 3600 * 2 } }),
      fetch(`${api}/info`, { next: { revalidate: 3600 * 2 } }),
    ])
    const statusJson = await statusRes.json()
    if (statusJson.ok && statusJson.commit) backendCommit = statusJson.commit
    const infoJson = await infoRes.json()
    if (infoJson.ok) email = infoJson.item?.about?.contactUrl || ""
  } catch {}

  return (
    <div className="footer">
      <div className="part left">
        <p>2026 okiscape</p>
        {email && <p>{email}</p>}
      </div>
      <div className="part right">
        <a href={process.env.GITHUB_REPO_URL} className="underline">source code</a>
        <p>frontend commit: {shortCommit(GIT_COMMIT)}</p>
        <p>backend commit: {shortCommit(backendCommit)}</p>
      </div>
    </div>
  )
}
