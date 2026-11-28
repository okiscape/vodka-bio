import "./facts.css"

type props = { apiBaseUrl: string }
type Fact = {key: string, value?: any}

export default function Facts({ apiBaseUrl }: props)
{
  const _examplefacts: Fact[] = [
    {key: "daily-usage distros", value: "arch linux, nixos(a little)"},
    {key: "dere- types", value: "<i>tsundere+yandere</i>"},
    {key: "languages", value: "russian(native), english(b2, selfrating)"},
    {key: "favs music genres", value: "edm, funk, phonk, rap, ambient, maidcore"},
    {key: "dont kill yourself"},
    {key: "keep human rights on everyone"},
  ]

  const facts = _examplefacts

  return (
    <div className="facts">
      <h1>more about me!</h1>
      <div className="content">
        {facts.map((fact) =>
          <div className="fact">
            <p className="key">{fact.key}</p>
            {fact.value && <div className="value" dangerouslySetInnerHTML={{ __html: fact.value }} />}
          </div>
        )
        }
      </div>
    </div>
  )
}
