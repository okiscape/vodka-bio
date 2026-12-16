import Header from "./components/header";
import UmamiScript from "./components/umamiScript";
import "./globals.css";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pageTitle = process.env.NODE_ENV == "development" ? "[dev] okiscape" : "okiscape"
  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
    <head>
     <title>{ pageTitle }</title>
     <link rel="icon" href="/icon.png" />
     <meta name="og:title" content="okiscape" />
     <meta name="og:description" content="hello! this is my personal website" />
     <meta name="theme-color" content="#B1B1B1" />

     <meta name="twitter:title" content="okiscape" />
     <meta name="twitter:description" content="fullstack developer & digital warrior" />
    </head>
    <body>
     <Header/>
     {children}
     <UmamiScript domain={process.env.DOMAIN ?? ''} website_id={process.env.UMAMI_WEBSITE_ID ?? ''} />
    </body>
   </html>
  );
}
