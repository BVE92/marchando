import { useEffect, useMemo, useRef, useState } from 'react'
import Konva from 'konva'
import { Circle, Group, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
import { useFloorPlanStore } from '../store/floorPlanStore'
import type { FloorTable } from '../types/floorPlan'

const GRID_SIZE = 24
const STATUS_COLORS = {
  free: { fill: '#ffffff', stroke: '#1f9d77', badge: '#dff7ef' },
  occupied: { fill: '#fff8f2', stroke: '#e87838', badge: '#fee9dc' },
  reserved: { fill: '#f7f4ff', stroke: '#8067d7', badge: '#eae4ff' },
}

export function FloorCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const transformerRef = useRef<Konva.Transformer>(null)
  const tableRefs = useRef<Record<string, Konva.Group>>({})
  const [size, setSize] = useState({ width: 900, height: 620 })
  const tables = useFloorPlanStore((state) => state.tables)
  const selectedId = useFloorPlanStore((state) => state.selectedId)
  const selectTable = useFloorPlanStore((state) => state.selectTable)
  const updateTable = useFloorPlanStore((state) => state.updateTable)

  useEffect(() => {
    if (!containerRef.current) return
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const transformer = transformerRef.current
    const node = selectedId ? tableRefs.current[selectedId] : undefined
    transformer?.nodes(node ? [node] : [])
    transformer?.getLayer()?.batchDraw()
  }, [selectedId, tables])

  const gridLines = useMemo(() => {
    const lines = []
    for (let x = 0; x < size.width; x += GRID_SIZE) lines.push(<Line key={`v-${x}`} points={[x, 0, x, size.height]} stroke="#e8e9e5" strokeWidth={1} />)
    for (let y = 0; y < size.height; y += GRID_SIZE) lines.push(<Line key={`h-${y}`} points={[0, y, size.width, y]} stroke="#e8e9e5" strokeWidth={1} />)
    return lines
  }, [size])

  return (
    <div className="canvas-container" ref={containerRef}>
      <Stage
        width={size.width}
        height={size.height}
        onMouseDown={(event) => { if (event.target === event.target.getStage()) selectTable(null) }}
        onTouchStart={(event) => { if (event.target === event.target.getStage()) selectTable(null) }}
      >
        <Layer listening={false}>{gridLines}</Layer>
        <Layer>
          <Rect x={38} y={34} width={Math.max(400, size.width - 76)} height={Math.max(360, size.height - 68)} fill="#fbfbf8" stroke="#b6b8b1" strokeWidth={3} cornerRadius={3} />
          <Rect x={38} y={218} width={10} height={112} fill="#f5f6f2" />
          <Line points={[40, 218, 82, 218]} stroke="#9ca099" strokeWidth={2} />
          <Line points={[40, 330, 82, 330]} stroke="#9ca099" strokeWidth={2} />
          <Rect x={size.width - 190} y={52} width={130} height={46} fill="#d9d3c8" cornerRadius={5} />
          <Text x={size.width - 176} y={68} text="BARRA" fontSize={12} fontStyle="bold" fill="#6f6b64" letterSpacing={2} />
          {tables.map((table) => (
            <TableNode
              key={table.id}
              table={table}
              selected={table.id === selectedId}
              setRef={(node) => { if (node) tableRefs.current[table.id] = node }}
              onSelect={() => selectTable(table.id)}
              onChange={(patch, recordHistory) => updateTable(table.id, patch, recordHistory)}
            />
          ))}
          <Transformer
            ref={transformerRef}
            rotateEnabled
            rotateAnchorOffset={24}
            borderStroke="#151713"
            borderDash={[5, 4]}
            anchorFill="#ffffff"
            anchorStroke="#151713"
            anchorSize={9}
            enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
            boundBoxFunc={(oldBox, newBox) => newBox.width < 58 || newBox.height < 58 ? oldBox : newBox}
          />
        </Layer>
      </Stage>
    </div>
  )
}

function TableNode({ table, selected, setRef, onSelect, onChange }: {
  table: FloorTable
  selected: boolean
  setRef: (node: Konva.Group | null) => void
  onSelect: () => void
  onChange: (patch: Partial<FloorTable>, recordHistory?: boolean) => void
}) {
  const colors = STATUS_COLORS[table.status]
  const isRound = table.shape === 'round'
  const radius = Math.min(table.width, table.height) / 2
  const seats = Array.from({ length: table.seats }, (_, index) => {
    const angle = (Math.PI * 2 * index) / table.seats - Math.PI / 2
    const rx = table.width / 2 + 15
    const ry = table.height / 2 + 15
    return { x: table.width / 2 + Math.cos(angle) * rx, y: table.height / 2 + Math.sin(angle) * ry }
  })

  return (
    <Group
      ref={setRef}
      x={table.x}
      y={table.y}
      width={table.width}
      height={table.height}
      rotation={table.rotation}
      draggable
      onClick={onSelect}
      onTap={onSelect}
      onDragStart={onSelect}
      onDragEnd={(event) => onChange({
        x: Math.round(event.target.x() / GRID_SIZE) * GRID_SIZE,
        y: Math.round(event.target.y() / GRID_SIZE) * GRID_SIZE,
      })}
      onTransformEnd={(event) => {
        const node = event.target
        const scaleX = node.scaleX()
        const scaleY = node.scaleY()
        node.scaleX(1)
        node.scaleY(1)
        onChange({
          x: Math.round(node.x()),
          y: Math.round(node.y()),
          width: Math.round(Math.max(58, table.width * scaleX)),
          height: Math.round(Math.max(58, table.height * scaleY)),
          rotation: Math.round(node.rotation()),
        })
      }}
    >
      {seats.map((seat, index) => <Circle key={index} x={seat.x} y={seat.y} radius={7} fill="#c9cbc5" stroke="#959990" strokeWidth={1} />)}
      {isRound ? (
        <Circle x={table.width / 2} y={table.height / 2} radius={radius} fill={colors.fill} stroke={colors.stroke} strokeWidth={selected ? 3 : 2} shadowColor="#252820" shadowBlur={selected ? 12 : 5} shadowOpacity={0.12} />
      ) : (
        <Rect width={table.width} height={table.height} fill={colors.fill} stroke={colors.stroke} strokeWidth={selected ? 3 : 2} cornerRadius={table.shape === 'square' ? 10 : 14} shadowColor="#252820" shadowBlur={selected ? 12 : 5} shadowOpacity={0.12} />
      )}
      <Text x={0} y={table.height / 2 - 17} width={table.width} text={table.name} align="center" fontSize={14} fontStyle="bold" fill="#282b26" />
      <Rect x={table.width / 2 - 18} y={table.height / 2 + 5} width={36} height={20} fill={colors.badge} cornerRadius={10} />
      <Text x={table.width / 2 - 18} y={table.height / 2 + 9} width={36} text={`${table.seats} p`} align="center" fontSize={10} fontStyle="bold" fill={colors.stroke} />
    </Group>
  )
}
