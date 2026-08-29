import { useEffect, useMemo, useRef, useState } from 'react'
import Konva from 'konva'
import { Circle, Ellipse, Group, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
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
  const verticalGuideRef = useRef<Konva.Line>(null)
  const horizontalGuideRef = useRef<Konva.Line>(null)
  const entityRefs = useRef<Record<string, Konva.Group>>({})
  const [size, setSize] = useState({ width: 900, height: 620 })
  const selection = useFloorPlanStore((state) => state.selection)
  const select = useFloorPlanStore((state) => state.select)
  const updateTable = useFloorPlanStore((state) => state.updateTable)
  const updateFixture = useFloorPlanStore((state) => state.updateFixture)
  const updateActiveSpace = useFloorPlanStore((state) => state.updateActiveSpace)
  const updateOutlinePoint = useFloorPlanStore((state) => state.updateOutlinePoint)
  const removeOutlinePoint = useFloorPlanStore((state) => state.removeOutlinePoint)
  const layerVisibility = useFloorPlanStore((state) => state.layerVisibility)
  const layerLocked = useFloorPlanStore((state) => state.layerLocked)

  useEffect(() => {
    if (!containerRef.current) return
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const key = selection ? `${selection.type}:${selection.id}` : ''
    const node = key && !(selection?.type === 'space' && space.outlineMode === 'custom') ? entityRefs.current[key] : undefined
    transformerRef.current?.nodes(node ? [node] : [])
    transformerRef.current?.getLayer()?.batchDraw()
  }, [selection, space])

  const gridLines = useMemo(() => {
    const lines = []
    const width = Math.max(size.width, space.roomWidth + 112)
    const height = Math.max(size.height, space.roomHeight + 112)
    for (let x = 0; x < width; x += GRID_SIZE) {
      const major = x % (GRID_SIZE * 5) === 0
      lines.push(<Line key={`v-${x}`} points={[x, 0, x, height]} stroke={major ? '#c8c5bc' : '#deddd5'} strokeWidth={major ? 1.2 : .7} opacity={major ? .72 : .8} />)
    }
    for (let y = 0; y < height; y += GRID_SIZE) {
      const major = y % (GRID_SIZE * 5) === 0
      lines.push(<Line key={`h-${y}`} points={[0, y, width, y]} stroke={major ? '#c8c5bc' : '#deddd5'} strokeWidth={major ? 1.2 : .7} opacity={major ? .72 : .8} />)
    }
    return lines
  }, [size, space.roomHeight, space.roomWidth])

  const clearSelection = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (event.target === event.target.getStage()) select(null)
    if (event.target.name() === 'floor-background') select({ type: 'space', id: space.id })
  }

  const stageWidth = Math.max(size.width, space.roomWidth + 112)
  const stageHeight = Math.max(size.height, space.roomHeight + 112)
  const smartAlignTable = (table: FloorTable, node: Konva.Group) => {
    const targetX = [ROOM_X + space.roomWidth / 2, ...space.tables.filter((item) => item.id !== table.id).map((item) => item.x + item.width / 2)]
    const targetY = [ROOM_Y + space.roomHeight / 2, ...space.tables.filter((item) => item.id !== table.id).map((item) => item.y + item.height / 2)]
    const centerX = node.x() + table.width / 2
    const centerY = node.y() + table.height / 2
    const nearestX = targetX.reduce((best, value) => Math.abs(value - centerX) < Math.abs(best - centerX) ? value : best, targetX[0])
    const nearestY = targetY.reduce((best, value) => Math.abs(value - centerY) < Math.abs(best - centerY) ? value : best, targetY[0])
    const vertical = Math.abs(nearestX - centerX) <= 8 ? nearestX : undefined
    const horizontal = Math.abs(nearestY - centerY) <= 8 ? nearestY : undefined
    if (vertical !== undefined) node.x(vertical - table.width / 2)
    if (horizontal !== undefined) node.y(horizontal - table.height / 2)
    verticalGuideRef.current?.x(vertical ?? 0)
    verticalGuideRef.current?.visible(vertical !== undefined)
    horizontalGuideRef.current?.y(horizontal ?? 0)
    horizontalGuideRef.current?.visible(horizontal !== undefined)
    verticalGuideRef.current?.getLayer()?.batchDraw()
  }
  const hideGuides = () => {
    verticalGuideRef.current?.visible(false)
    horizontalGuideRef.current?.visible(false)
    verticalGuideRef.current?.getLayer()?.batchDraw()
  }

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
            onPointChange={updateOutlinePoint}
            onPointRemove={removeOutlinePoint}
          />
          {space.tableGroups.map((group) => <TableGroupLink key={group.id} group={group} tables={space.tables} visible={layerVisibility.furniture} />)}
          {space.fixtures.filter((fixture) => layerVisibility[fixture.kind === 'restricted' ? 'restricted' : 'structure']).map((fixture) => (
            <FixtureNode
              key={fixture.id}
              fixture={fixture}
              selected={selection?.type === 'fixture' && selection.id === fixture.id}
              setRef={(node) => { if (node) entityRefs.current[`fixture:${fixture.id}`] = node }}
              onSelect={() => select({ type: 'fixture', id: fixture.id })}
              onChange={(patch) => updateFixture(fixture.id, patch)}
              locked={layerLocked[fixture.kind === 'restricted' ? 'restricted' : 'structure']}
            />
          ))}
          {layerVisibility.furniture && space.tables.map((table) => (
            <TableNode
              key={table.id}
              table={table}
              selected={selection?.type === 'table' && selection.id === table.id}
              setRef={(node) => { if (node) entityRefs.current[`table:${table.id}`] = node }}
              onSelect={() => select({ type: 'table', id: table.id })}
              onChange={(patch) => updateTable(table.id, patch)}
              locked={layerLocked.furniture}
              collision={tableHasClearanceConflict(table, space.tables)}
              onSmartDrag={(node) => smartAlignTable(table, node)}
              onDragFinish={hideGuides}
            />
          ))}
          <Line ref={verticalGuideRef} points={[0, 0, 0, stageHeight]} stroke="#bd8a38" strokeWidth={1} dash={[5, 4]} listening={false} visible={false} />
          <Line ref={horizontalGuideRef} points={[0, 0, stageWidth, 0]} stroke="#bd8a38" strokeWidth={1} dash={[5, 4]} listening={false} visible={false} />
          <Transformer
            ref={transformerRef}
            rotateEnabled={selection?.type !== 'space'} rotateAnchorOffset={24} borderStroke="#741f2d" borderDash={[5, 4]}
            anchorFill="#ffffff" anchorStroke="#151713" anchorSize={9}
            keepRatio={false}
            enabledAnchors={['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right']}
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

function RoomBoundary({ space, selected, setRef, onSelect, onChange, onPointChange, onPointRemove }: {
  space: FloorSpace
  selected: boolean
  setRef: (node: Konva.Group | null) => void
  onSelect: () => void
  onChange: (patch: { roomWidth?: number; roomHeight?: number }) => void
  onPointChange: (index: number, point: { x: number; y: number }) => void
  onPointRemove: (index: number) => void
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
      {space.outlineMode === 'rectangle' ? <Rect
        name="floor-background" width={space.roomWidth} height={space.roomHeight} fill="#fffdf7"
        stroke={selected ? '#762131' : '#5f5a52'} strokeWidth={selected ? 4 : 3} cornerRadius={2}
        shadowColor="#3b1b20" shadowBlur={22} shadowOpacity={.18} shadowOffsetY={8}
      /> : <Line
        name="floor-background" points={space.outline.flatMap((point) => [point.x, point.y])} closed fill="#fffdf7"
        stroke={selected ? '#762131' : '#5f5a52'} strokeWidth={selected ? 4 : 3}
        shadowColor="#3b1b20" shadowBlur={22} shadowOpacity={.18} shadowOffsetY={8}
      />}
      <Line points={[0, -13, space.roomWidth, -13]} stroke="#a87528" strokeWidth={1} />
      <Line points={[0, -18, 0, -8]} stroke="#a87528" strokeWidth={1} />
      <Line points={[space.roomWidth, -18, space.roomWidth, -8]} stroke="#a87528" strokeWidth={1} />
      <Text x={space.roomWidth / 2 - 32} y={-31} width={64} text={widthLabel} align="center" fontSize={10} fontStyle="bold" fill="#6d2633" />
      <Line points={[-13, 0, -13, space.roomHeight]} stroke="#a87528" strokeWidth={1} />
      <Line points={[-18, 0, -8, 0]} stroke="#a87528" strokeWidth={1} />
      <Line points={[-18, space.roomHeight, -8, space.roomHeight]} stroke="#a87528" strokeWidth={1} />
      <Text x={-39} y={space.roomHeight / 2 + 32} width={64} text={heightLabel} align="center" fontSize={10} fontStyle="bold" fill="#6d2633" rotation={-90} />
      {space.outlineMode === 'custom' && selected && space.outline.map((point, index) => <Circle
        key={index} x={point.x} y={point.y} radius={8} fill="#e0ad5c" stroke="#6f1827" strokeWidth={2} draggable
        onDragEnd={(event) => onPointChange(index, { x: Math.round(event.target.x() / GRID_SIZE) * GRID_SIZE, y: Math.round(event.target.y() / GRID_SIZE) * GRID_SIZE })}
        onDblClick={() => onPointRemove(index)} onDblTap={() => onPointRemove(index)}
      />)}
    </Group>
  )
}

function InteractiveGroup({ entity, setRef, onSelect, onChange, children, locked = false, onSmartDrag, onDragFinish }: {
  entity: Pick<FloorTable | FloorFixture, 'x' | 'y' | 'width' | 'height' | 'rotation'>
  setRef: (node: Konva.Group | null) => void
  onSelect: () => void
  onChange: (patch: { x?: number; y?: number; width?: number; height?: number; rotation?: number }) => void
  children: React.ReactNode
  locked?: boolean
  onSmartDrag?: (node: Konva.Group) => void
  onDragFinish?: () => void
}) {
  return (
    <Group
      ref={setRef} x={entity.x} y={entity.y} width={entity.width} height={entity.height} rotation={entity.rotation} draggable={!locked}
      onClick={onSelect} onTap={onSelect} onDragStart={onSelect}
      onDragMove={(event) => onSmartDrag?.(event.target as Konva.Group)}
      onDragEnd={(event) => {
        const node = event.target as Konva.Group
        onSmartDrag?.(node)
        onChange({
          x: onSmartDrag ? Math.round(node.x()) : Math.round(node.x() / GRID_SIZE) * GRID_SIZE,
          y: onSmartDrag ? Math.round(node.y()) : Math.round(node.y() / GRID_SIZE) * GRID_SIZE,
        })
        onDragFinish?.()
      }}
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

function FixtureNode({ fixture, selected, setRef, onSelect, onChange, locked }: {
  fixture: FloorFixture; selected: boolean; locked: boolean; setRef: (node: Konva.Group | null) => void; onSelect: () => void; onChange: (patch: Partial<FloorFixture>) => void
}) {
  const common = { stroke: selected ? '#762131' : '#5a554e', strokeWidth: selected ? 3 : 2 }
  return (
    <InteractiveGroup entity={fixture} setRef={setRef} onSelect={onSelect} onChange={onChange} locked={locked}>
      {fixture.kind === 'wall' && <Rect width={fixture.width} height={fixture.height} fill="#4e4a45" {...common} shadowColor="#2b1d1c" shadowBlur={5} shadowOpacity={.22} />}
      {fixture.kind === 'column' && <><Rect width={fixture.width} height={fixture.height} fillLinearGradientStartPoint={{ x: 0, y: 0 }} fillLinearGradientEndPoint={{ x: fixture.width, y: fixture.height }} fillLinearGradientColorStops={[0, '#eee4d5', .55, '#cbbca8', 1, '#a99883']} cornerRadius={3} {...common} shadowColor="#3b2d29" shadowBlur={7} shadowOpacity={.18} /><Line points={[5, 5, fixture.width - 5, fixture.height - 5]} stroke="#a18b72" /><Line points={[fixture.width - 5, 5, 5, fixture.height - 5]} stroke="#a18b72" /></>}
      {fixture.kind === 'bar' && <><Rect width={fixture.width} height={fixture.height} fillLinearGradientStartPoint={{ x: 0, y: 0 }} fillLinearGradientEndPoint={{ x: 0, y: fixture.height }} fillLinearGradientColorStops={[0, '#e9decf', .5, '#cbb9a3', 1, '#a99378']} cornerRadius={6} {...common} shadowColor="#3f2926" shadowBlur={9} shadowOpacity={.2} shadowOffsetY={3} /><Line points={[7, 7, fixture.width - 7, 7]} stroke="rgba(255,255,255,.65)" strokeWidth={1} /><Text y={fixture.height / 2 - 6} width={fixture.width} text={fixture.name.toUpperCase()} align="center" fontSize={11} fontStyle="bold" fill="#5f4d43" letterSpacing={1.5} /></>}
      {fixture.kind === 'door' && <><Line points={[0, fixture.height / 2, fixture.width, fixture.height / 2]} {...common} /><Line points={[0, fixture.height / 2, fixture.width * .72, -fixture.width * .35]} stroke="#8f948b" strokeWidth={2} /><Line points={[fixture.width, fixture.height / 2, fixture.width * .92, fixture.height / 2 - 8]} stroke="#7a1f2b" strokeWidth={3} /></>}
      {fixture.kind === 'window' && <><Rect width={fixture.width} height={fixture.height} fill="#dcecf0" stroke={selected ? '#7a1f2b' : '#57808a'} strokeWidth={selected ? 3 : 2} /><Line points={[4, fixture.height / 2, fixture.width - 4, fixture.height / 2]} stroke="#ffffff" strokeWidth={2} /></>}
      {fixture.kind === 'restricted' && <><Rect width={fixture.width} height={fixture.height} fill="rgba(185,72,58,.12)" stroke="#a8403b" strokeWidth={selected ? 3 : 2} dash={[8, 5]} cornerRadius={5} shadowColor="#7a241f" shadowBlur={6} shadowOpacity={.1} />{Array.from({ length: Math.ceil(fixture.width / 18) }, (_, index) => <Line key={index} points={[index * 18, fixture.height, Math.min(fixture.width, index * 18 + fixture.height), 0]} stroke="rgba(159,54,48,.28)" strokeWidth={5} />)}<Text y={fixture.height / 2 - 6} width={fixture.width} text="NO TRANSITABLE" align="center" fontSize={9} fontStyle="bold" fill="#8b312c" /></>}
    </InteractiveGroup>
  )
}

function TableNode({ table, selected, setRef, onSelect, onChange, locked, collision, onSmartDrag, onDragFinish }: {
  table: FloorTable; selected: boolean; locked: boolean; collision: boolean; setRef: (node: Konva.Group | null) => void; onSelect: () => void; onChange: (patch: Partial<FloorTable>) => void; onSmartDrag: (node: Konva.Group) => void; onDragFinish: () => void
}) {
  const colors = STATUS_COLORS[table.status]
  const seats = chairPositions(table)
  return (
    <InteractiveGroup entity={table} setRef={setRef} onSelect={onSelect} onChange={onChange} locked={locked} onSmartDrag={onSmartDrag} onDragFinish={onDragFinish}>
      {seats.map((seat, index) => <Circle key={index} x={seat.x} y={seat.y} radius={7} fillLinearGradientStartPoint={{ x: -4, y: -4 }} fillLinearGradientEndPoint={{ x: 5, y: 5 }} fillLinearGradientColorStops={[0, '#eee8de', .6, '#c6bcae', 1, '#998f83']} stroke="#80776d" strokeWidth={1} shadowColor="#3f3731" shadowBlur={3} shadowOpacity={.15} />)}
      {table.shape === 'round' || table.shape === 'oval'
        ? <Ellipse x={table.width / 2} y={table.height / 2} radiusX={table.width / 2} radiusY={table.height / 2} fill={colors.fill} stroke={colors.stroke} strokeWidth={selected ? 3 : 2} shadowColor="#252820" shadowBlur={selected ? 12 : 5} shadowOpacity={.12} />
        : <Rect width={table.width} height={table.height} fill={colors.fill} stroke={colors.stroke} strokeWidth={selected ? 3 : 2} cornerRadius={table.shape === 'square' ? 10 : 14} shadowColor="#252820" shadowBlur={selected ? 12 : 5} shadowOpacity={.12} />}
      <Text y={table.height / 2 - 17} width={table.width} text={table.name} align="center" fontSize={14} fontStyle="bold" fill="#282b26" />
      <Rect x={table.width / 2 - 18} y={table.height / 2 + 5} width={36} height={20} fill={colors.badge} cornerRadius={10} />
      <Text x={table.width / 2 - 18} y={table.height / 2 + 9} width={36} text={`${table.seats} p`} align="center" fontSize={10} fontStyle="bold" fill={colors.stroke} />
      {collision && <><Circle x={table.width - 2} y={2} radius={10} fill="#c64e40" /><Text x={table.width - 7} y={-5} text="!" fontSize={13} fontStyle="bold" fill="#fff" /></>}
    </InteractiveGroup>
  )
}

function TableGroupLink({ group, tables, visible }: { group: { id: string; tableIds: string[] }; tables: FloorTable[]; visible: boolean }) {
  if (!visible) return null
  const members = group.tableIds.map((id) => tables.find((table) => table.id === id)).filter((table): table is FloorTable => Boolean(table))
  if (members.length < 2) return null
  const points = members.flatMap((table) => [table.x + table.width / 2, table.y + table.height / 2])
  const centerX = members.reduce((sum, table) => sum + table.x + table.width / 2, 0) / members.length
  const centerY = members.reduce((sum, table) => sum + table.y + table.height / 2, 0) / members.length
  return <Group listening={false}><Line points={points} stroke="#b37b2c" strokeWidth={4} dash={[8, 5]} opacity={.8} /><Rect x={centerX - 30} y={centerY - 12} width={60} height={24} fill="#fff4dc" stroke="#c28a39" cornerRadius={12} /><Text x={centerX - 30} y={centerY - 7} width={60} text={`Grupo ${members.length}`} align="center" fontSize={10} fontStyle="bold" fill="#8a5c1f" /></Group>
}

function tableHasClearanceConflict(table: FloorTable, tables: FloorTable[]) {
  const clearance = 18
  return tables.some((other) => other.id !== table.id
    && table.x - clearance < other.x + other.width
    && table.x + table.width + clearance > other.x
    && table.y - clearance < other.y + other.height
    && table.y + table.height + clearance > other.y)
}

function chairPositions(table: FloorTable) {
  const offset = 14
  if (table.shape === 'round' || table.shape === 'oval') {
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
