import { useEffect, useMemo, useRef, useState } from 'react'
import Konva from 'konva'
import { Circle, Group, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
import { useFloorPlanStore } from '../store/floorPlanStore'
import type { FloorFixture, FloorSpace, FloorTable } from '../types/floorPlan'

const GRID_SIZE = 24
const ROOM_X = 56
const ROOM_Y = 56
const PIXELS_PER_METER = 48
const STATUS_COLORS = {
  free: { fill: '#ffffff', stroke: '#1f9d77', badge: '#dff7ef' },
  occupied: { fill: '#fff8f2', stroke: '#e87838', badge: '#fee9dc' },
  reserved: { fill: '#f7f4ff', stroke: '#8067d7', badge: '#eae4ff' },
}

export function FloorCanvas({ space }: { space: FloorSpace }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const transformerRef = useRef<Konva.Transformer>(null)
  const entityRefs = useRef<Record<string, Konva.Group>>({})
  const [size, setSize] = useState({ width: 900, height: 620 })
  const selection = useFloorPlanStore((state) => state.selection)
  const select = useFloorPlanStore((state) => state.select)
  const updateTable = useFloorPlanStore((state) => state.updateTable)
  const updateFixture = useFloorPlanStore((state) => state.updateFixture)
  const updateActiveSpace = useFloorPlanStore((state) => state.updateActiveSpace)

  useEffect(() => {
    if (!containerRef.current) return
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const key = selection ? `${selection.type}:${selection.id}` : ''
    const node = key ? entityRefs.current[key] : undefined
    transformerRef.current?.nodes(node ? [node] : [])
    transformerRef.current?.getLayer()?.batchDraw()
  }, [selection, space])

  const gridLines = useMemo(() => {
    const lines = []
    const width = Math.max(size.width, space.roomWidth + 112)
    const height = Math.max(size.height, space.roomHeight + 112)
    for (let x = 0; x < width; x += GRID_SIZE) lines.push(<Line key={`v-${x}`} points={[x, 0, x, height]} stroke="#e3e6df" strokeWidth={1} />)
    for (let y = 0; y < height; y += GRID_SIZE) lines.push(<Line key={`h-${y}`} points={[0, y, width, y]} stroke="#e3e6df" strokeWidth={1} />)
    return lines
  }, [size, space.roomHeight, space.roomWidth])

  const clearSelection = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (event.target === event.target.getStage()) select(null)
    if (event.target.name() === 'floor-background') select({ type: 'space', id: space.id })
  }

  const stageWidth = Math.max(size.width, space.roomWidth + 112)
  const stageHeight = Math.max(size.height, space.roomHeight + 112)

  return (
    <div className="canvas-container" ref={containerRef}>
      <Stage width={stageWidth} height={stageHeight} onMouseDown={clearSelection} onTouchStart={clearSelection}>
        <Layer listening={false}>{gridLines}</Layer>
        <Layer>
          <RoomBoundary
            space={space}
            selected={selection?.type === 'space'}
            setRef={(node) => { if (node) entityRefs.current[`space:${space.id}`] = node }}
            onSelect={() => select({ type: 'space', id: space.id })}
            onChange={(patch) => updateActiveSpace(patch)}
          />
          {space.fixtures.map((fixture) => (
            <FixtureNode
              key={fixture.id}
              fixture={fixture}
              selected={selection?.type === 'fixture' && selection.id === fixture.id}
              setRef={(node) => { if (node) entityRefs.current[`fixture:${fixture.id}`] = node }}
              onSelect={() => select({ type: 'fixture', id: fixture.id })}
              onChange={(patch) => updateFixture(fixture.id, patch)}
            />
          ))}
          {space.tables.map((table) => (
            <TableNode
              key={table.id}
              table={table}
              selected={selection?.type === 'table' && selection.id === table.id}
              setRef={(node) => { if (node) entityRefs.current[`table:${table.id}`] = node }}
              onSelect={() => select({ type: 'table', id: table.id })}
              onChange={(patch) => updateTable(table.id, patch)}
            />
          ))}
          <Transformer
            ref={transformerRef}
            rotateEnabled={selection?.type !== 'space'} rotateAnchorOffset={24} borderStroke="#173f36" borderDash={[5, 4]}
            anchorFill="#ffffff" anchorStroke="#151713" anchorSize={9}
            enabledAnchors={selection?.type === 'space'
              ? ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right']
              : ['top-left', 'top-right', 'bottom-left', 'bottom-right']}
            boundBoxFunc={(oldBox, newBox) => {
              const minimum = selection?.type === 'space' ? 192 : 8
              return newBox.width < minimum || newBox.height < minimum ? oldBox : newBox
            }}
          />
        </Layer>
      </Stage>
    </div>
  )
}

function RoomBoundary({ space, selected, setRef, onSelect, onChange }: {
  space: FloorSpace
  selected: boolean
  setRef: (node: Konva.Group | null) => void
  onSelect: () => void
  onChange: (patch: { roomWidth?: number; roomHeight?: number }) => void
}) {
  const widthLabel = `${(space.roomWidth / PIXELS_PER_METER).toFixed(1)} m`
  const heightLabel = `${(space.roomHeight / PIXELS_PER_METER).toFixed(1)} m`
  return (
    <Group
      ref={setRef} x={ROOM_X} y={ROOM_Y} width={space.roomWidth} height={space.roomHeight}
      onClick={onSelect} onTap={onSelect}
      onTransformEnd={(event) => {
        const node = event.target
        const width = Math.max(192, space.roomWidth * node.scaleX())
        const height = Math.max(192, space.roomHeight * node.scaleY())
        node.scaleX(1); node.scaleY(1); node.x(ROOM_X); node.y(ROOM_Y)
        onChange({ roomWidth: Math.round(width / GRID_SIZE) * GRID_SIZE, roomHeight: Math.round(height / GRID_SIZE) * GRID_SIZE })
      }}
    >
      <Rect
        name="floor-background" width={space.roomWidth} height={space.roomHeight}
        fill="#fffdf7" stroke={selected ? '#1d745b' : '#777d73'} strokeWidth={selected ? 4 : 3}
        cornerRadius={2} shadowColor="#26342e" shadowBlur={14} shadowOpacity={.12} shadowOffsetY={5}
      />
      <Line points={[0, -13, space.roomWidth, -13]} stroke="#858b82" strokeWidth={1} />
      <Line points={[0, -18, 0, -8]} stroke="#858b82" strokeWidth={1} />
      <Line points={[space.roomWidth, -18, space.roomWidth, -8]} stroke="#858b82" strokeWidth={1} />
      <Text x={space.roomWidth / 2 - 32} y={-31} width={64} text={widthLabel} align="center" fontSize={10} fontStyle="bold" fill="#5f655d" />
      <Line points={[-13, 0, -13, space.roomHeight]} stroke="#858b82" strokeWidth={1} />
      <Line points={[-18, 0, -8, 0]} stroke="#858b82" strokeWidth={1} />
      <Line points={[-18, space.roomHeight, -8, space.roomHeight]} stroke="#858b82" strokeWidth={1} />
      <Text x={-39} y={space.roomHeight / 2 + 32} width={64} text={heightLabel} align="center" fontSize={10} fontStyle="bold" fill="#5f655d" rotation={-90} />
    </Group>
  )
}

function InteractiveGroup({ entity, setRef, onSelect, onChange, children }: {
  entity: Pick<FloorTable | FloorFixture, 'x' | 'y' | 'width' | 'height' | 'rotation'>
  setRef: (node: Konva.Group | null) => void
  onSelect: () => void
  onChange: (patch: { x?: number; y?: number; width?: number; height?: number; rotation?: number }) => void
  children: React.ReactNode
}) {
  return (
    <Group
      ref={setRef} x={entity.x} y={entity.y} width={entity.width} height={entity.height} rotation={entity.rotation} draggable
      onClick={onSelect} onTap={onSelect} onDragStart={onSelect}
      onDragEnd={(event) => onChange({ x: Math.round(event.target.x() / GRID_SIZE) * GRID_SIZE, y: Math.round(event.target.y() / GRID_SIZE) * GRID_SIZE })}
      onTransformEnd={(event) => {
        const node = event.target
        const scaleX = node.scaleX()
        const scaleY = node.scaleY()
        node.scaleX(1); node.scaleY(1)
        onChange({
          x: Math.round(node.x()), y: Math.round(node.y()),
          width: Math.round(Math.max(8, entity.width * scaleX)), height: Math.round(Math.max(8, entity.height * scaleY)), rotation: Math.round(node.rotation()),
        })
      }}
    >{children}</Group>
  )
}

function FixtureNode({ fixture, selected, setRef, onSelect, onChange }: {
  fixture: FloorFixture; selected: boolean; setRef: (node: Konva.Group | null) => void; onSelect: () => void; onChange: (patch: Partial<FloorFixture>) => void
}) {
  const common = { stroke: selected ? '#1d745b' : '#62675f', strokeWidth: selected ? 3 : 2 }
  return (
    <InteractiveGroup entity={fixture} setRef={setRef} onSelect={onSelect} onChange={onChange}>
      {fixture.kind === 'wall' && <Rect width={fixture.width} height={fixture.height} fill="#656961" {...common} />}
      {fixture.kind === 'column' && <><Rect width={fixture.width} height={fixture.height} fill="#d4d6d0" cornerRadius={3} {...common} /><Line points={[5, 5, fixture.width - 5, fixture.height - 5]} stroke="#a5a9a1" /><Line points={[fixture.width - 5, 5, 5, fixture.height - 5]} stroke="#a5a9a1" /></>}
      {fixture.kind === 'bar' && <><Rect width={fixture.width} height={fixture.height} fill="#d9d3c8" cornerRadius={6} {...common} /><Text y={fixture.height / 2 - 6} width={fixture.width} text={fixture.name.toUpperCase()} align="center" fontSize={11} fontStyle="bold" fill="#68655e" letterSpacing={1.5} /></>}
      {fixture.kind === 'door' && <><Line points={[0, fixture.height / 2, fixture.width, fixture.height / 2]} {...common} /><Line points={[0, fixture.height / 2, fixture.width * .72, -fixture.width * .35]} stroke="#8f948b" strokeWidth={2} /><Line points={[fixture.width, fixture.height / 2, fixture.width * .92, fixture.height / 2 - 8]} stroke="#1d745b" strokeWidth={3} /></>}
    </InteractiveGroup>
  )
}

function TableNode({ table, selected, setRef, onSelect, onChange }: {
  table: FloorTable; selected: boolean; setRef: (node: Konva.Group | null) => void; onSelect: () => void; onChange: (patch: Partial<FloorTable>) => void
}) {
  const colors = STATUS_COLORS[table.status]
  const radius = Math.min(table.width, table.height) / 2
  const seats = chairPositions(table)
  return (
    <InteractiveGroup entity={table} setRef={setRef} onSelect={onSelect} onChange={onChange}>
      {seats.map((seat, index) => <Circle key={index} x={seat.x} y={seat.y} radius={7} fill="#c9cbc5" stroke="#959990" strokeWidth={1} />)}
      {table.shape === 'round'
        ? <Circle x={table.width / 2} y={table.height / 2} radius={radius} fill={colors.fill} stroke={colors.stroke} strokeWidth={selected ? 3 : 2} shadowColor="#252820" shadowBlur={selected ? 12 : 5} shadowOpacity={.12} />
        : <Rect width={table.width} height={table.height} fill={colors.fill} stroke={colors.stroke} strokeWidth={selected ? 3 : 2} cornerRadius={table.shape === 'square' ? 10 : 14} shadowColor="#252820" shadowBlur={selected ? 12 : 5} shadowOpacity={.12} />}
      <Text y={table.height / 2 - 17} width={table.width} text={table.name} align="center" fontSize={14} fontStyle="bold" fill="#282b26" />
      <Rect x={table.width / 2 - 18} y={table.height / 2 + 5} width={36} height={20} fill={colors.badge} cornerRadius={10} />
      <Text x={table.width / 2 - 18} y={table.height / 2 + 9} width={36} text={`${table.seats} p`} align="center" fontSize={10} fontStyle="bold" fill={colors.stroke} />
    </InteractiveGroup>
  )
}

function chairPositions(table: FloorTable) {
  const offset = 14
  if (table.shape === 'round') {
    return Array.from({ length: table.seats }, (_, index) => {
      const angle = (Math.PI * 2 * index) / table.seats - Math.PI / 2
      return { x: table.width / 2 + Math.cos(angle) * (table.width / 2 + offset), y: table.height / 2 + Math.sin(angle) * (table.height / 2 + offset) }
    })
  }

  const perimeter = 2 * (table.width + table.height)
  const step = perimeter / table.seats
  return Array.from({ length: table.seats }, (_, index) => {
    const distance = (index + .5) * step
    if (distance < table.width) return { x: distance, y: -offset }
    if (distance < table.width + table.height) return { x: table.width + offset, y: distance - table.width }
    if (distance < table.width * 2 + table.height) return { x: table.width - (distance - table.width - table.height), y: table.height + offset }
    return { x: -offset, y: table.height - (distance - table.width * 2 - table.height) }
  })
}
