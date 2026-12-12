import Header from "../components/header";
import "../globals.css";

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
			</head>
    <body>
     <Header/>
     {children}
    </body>
   </html>
  );
}
