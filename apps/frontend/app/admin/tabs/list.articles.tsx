'use client'

import { ArticleItem } from "@/app/articles/types"

export default function ArticlesList({ items, onNew, onEdit, onRemove }: {
  items: ArticleItem[]
  onNew: () => void
  onEdit: (item: ArticleItem) => void
  onRemove: (id: number) => void
}) {
  return (
    <>
      <button onClick={onNew}
        className="text-sm self-start opacity-60 hover:opacity-100">
        + new article
      </button>
      <div className="admin-grid-list">
        {items.map(item => (
          <div key={item.id} className="flex flex-col gap-2">
            {item.banner && <img src={item.banner} className="w-full h-24 object-cover" />}
            <p className="font-bold">{item.title}</p>
            {item.summary && <p className="text-xs opacity-60">{item.summary}</p>}
            <p className="text-xs opacity-40">{item.scores.length} score(s)</p>
            <div className="flex gap-2 mt-1">
              <button onClick={() => onEdit(item)}
                className="text-xs">edit</button>
              <button onClick={() => onRemove(item.id)}
                className="text-xs opacity-40 hover:opacity-100">delete</button>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
