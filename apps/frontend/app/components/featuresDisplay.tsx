'use client'

import { useEffect, useState } from "react"
import "./featuresDisplay.css"

type Props = {
    apiBaseUrl: string
}

interface Project {
    id: number
    title: string
    description: string
    url: string
}

export default function FeaturesDisplay({apiBaseUrl}: Props) {
    const [projects, setProjects] = useState<Project[]>([])
    const [loading, setLoading] = useState(true)

    async function fetchProjects() {
      if (!apiBaseUrl) {
        console.error('API_BASEURL is not defined')
        setLoading(false)
        return
      }
      try {
        setLoading(true)
        const projectsRes = await fetch(`${apiBaseUrl}/projects`)
        const projectsJson = await projectsRes.json()
        if (projectsJson.ok) {
          setProjects(projectsJson.items)
        }
      } catch {} finally {
        setLoading(false)
      }
    }
    useEffect(() => {
        fetchProjects();
    }, [apiBaseUrl])

    return (
        <div className="featdisplay">
            <div className="item">
                <video src="/videos/anvil.mkv" autoPlay loop
                    className="preview" />
                <div className="content">
                    <h1>My projects</h1>
                    <p>i also like to create stuff</p>
                    <div className="buttons">
                        {loading && <p>trying to load projects...</p>}
                        {!loading && projects.map(
                            (project) =>
                                <a className="hover-fill" href={project.url} key={project.id}>
                                    <div className="meta">
                                        <p>{project.title}</p>
                                        <p className="description">{project.description}</p>
                                    </div>
                                </a>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
