import { Metadata } from "next"

export const dynamic = 'force-dynamic'

export async function generateMetadata({
}): Promise<Metadata> {
  const description = "okiscape's shitpost gallery"

  return {
    title: 'okiscape: gallery',
    description,
    openGraph: {
      title: 'okiscape: gallery',
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title: 'okiscape: gallery',
      description,
      creator: 'okiscape',
    },
  }
}

export default async function App() {
 const apiBase = process.env.API_BASEURL ?? ""
 let galleryFetch: { items: { source: string, caption: string, display?: boolean }[] } | null = null
 try {
  const _shitpostsFetch = await fetch(`${apiBase}/gallery`, { cache: "no-store" })
  if (_shitpostsFetch.ok) {
   galleryFetch = await _shitpostsFetch.json()
  }
 } catch { /* show empty gallery */ }
 if (!galleryFetch?.items) {
  galleryFetch = { items: [] }
 }

 return (
  <div className="flex flex-col items-center">
   <p className="mt-30 mb-5 text-4xl">my shitpost gallery!</p>
   <p className="mb-10 text-lg content-center">here i "post" any pictures that i find funny asf or decided to place here</p>
    {galleryFetch && <div className="shitpostgallery content">
     {galleryFetch.items.map((item, i) => (
      <div key={i} className="gallery-item">
       <img src={`${apiBase}${item.source}`} title={item.caption} alt="" />
      </div>
     ))}
     </div>
    }
   </div>
 )
}
