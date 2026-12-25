import "./globals.css";
import "./page.css";
import { Montserrat_Underline } from 'next/font/google'

import { redirect } from "next/navigation";

import TabSelector from "./components/tabSelector"
import Banners from "./components/banners"
import ShoutBox from "./components/shoutBox";
import Features from "./components/featuresDisplay"
import Otoring from "./components/otoring";
import Donates from "./components/donates";
import Facts from "./components/facts";
import Redirects from "./components/redirects";
import Footer from "./components/footer";
import { Metadata } from "next";

const montserratUnderline = Montserrat_Underline({
  subsets: ['latin'],
})

export const dynamic = 'force-dynamic'

export async function generateMetadata({
}): Promise<Metadata> {
  const description = "digital warrior, fullstack developer for more than 6 years and awesome friend!"
  const title = "okiscape"

  return {
    title: title,
    description,
    openGraph: {
      title: title,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title: title,
      description,
      creator: 'okiscape',
    },
  }
}


async function App() {

  let lastupdateJson: { ok: boolean, lastUpdates: { frontend: number, backend: number } } | null = null
  try {
    const _lastupdateFetch = await fetch(`${process.env.API_BASEURL}/last_update`, {
      cache: "no-store",
    })
    if (!_lastupdateFetch.ok) {
      return redirect("/unavailable")
    }
    lastupdateJson = await _lastupdateFetch.json() as { ok: boolean, lastUpdates: { frontend: number, backend: number } }
    if (!lastupdateJson?.ok) {
      return redirect("/unavailable")
    }
  } catch {
    return redirect("/unavailable")
  }
  const lastUpdateProps = {
    frontend: lastupdateJson?.lastUpdates?.frontend ?? 0,
    backend: lastupdateJson?.lastUpdates?.backend ?? 0,
  }

  const apiBaseUrl = process.env.API_BASEURL ?? ""

  return (
    <div className={montserratUnderline.className + " main-page"}>
      <div className="hero">
        <div className="content">
          <video src="/videos/spinning.mkv" autoPlay loop className="spinningvideo" />
          <TabSelector lastUpdate={lastUpdateProps}
            senkoReferral={process.env.SENKODIGITAL_REFERRAL ?? ""}
            githubRepoUrl={process.env.GITHUB_REPO_URL ?? ""}
            apiBaseUrl={apiBaseUrl}
          />
        </div>
        <Otoring/>
      </div>

      <Redirects/>

      <Facts apiBaseUrl={apiBaseUrl} />

      <Features apiBaseUrl={apiBaseUrl} />

      <Donates apiBaseUrl={apiBaseUrl} />

      <div className="shout-banners">
        <ShoutBox apiBaseUrl={apiBaseUrl} />

        <Banners apiBaseUrl={apiBaseUrl} />
      </div>

      <Footer/>
    </div>
  );
}
export default App;
