/**
 * The example screens: every board of the design canvas, with its example people and made-up
 * agents, clickable as on the canvas. Only Branchy Dev shows them.
 */
import { createElement, useEffect, useState, type Component } from 'react'
import { piece, setLinkHandler } from '../dc/runtime'
import { boardOf, type Board } from '../dc/screens'

const HOME: Board = { screen: 'T3Home', start: '' }

export function Example() {
  const [at, setAt] = useState<{ board: Board; visit: number }>({ board: HOME, visit: 0 })

  useEffect(() => {
    setLinkHandler((file) => {
      const board = boardOf(file)
      // A sheet of the canvas (the standard, the movements) is not a place in the program.
      if (!board || !piece(board.screen) || !board.screen.startsWith('T3')) return
      setAt((now) => ({ board, visit: now.visit + 1 }))
    })
    return () => setLinkHandler(() => {})
  }, [])

  const made = piece(at.board.screen)
  if (!made) return <div className="b-empty">This screen is missing: {at.board.screen}</div>
  // A new visit starts the screen afresh, as opening a board does.
  return createElement(made as unknown as typeof Component, { key: at.visit, start: at.board.start } as never)
}
