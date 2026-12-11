import Unavailable from "./client-page";

export default function UnavailableServerPage() {
  return (
    <Unavailable apiBaseUrl={ process.env.API_BASEURL ?? ""} />
  )
}
