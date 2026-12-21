import "./header.css";

const roots = [
 {name: "main", href: "/"},
 {name: "gallery", href: "/gallery"},
 {name: "articles", href: "/articles"},
 {name: "questionnaires", href: "/questionnaires"},
]

export default function Header() {
 return (
  <div className="flex gap-5 header-container">
   {roots.map((root) => (
    <a key={roots.indexOf(root)} href={root.href}>
     {root.name}
    </a>
   ))}
  </div>
 )
}
