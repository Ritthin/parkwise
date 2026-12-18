import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Edges, Float, OrbitControls, Sparkles } from '@react-three/drei'
import type { Group, Mesh } from 'three'

const GOLD = '#f2c969'
const FLOORS = [-1.05, 0, 1.05]
const COLS = 8

// deterministic pseudo-random so the layout never flickers between renders
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

function Floor({ y, seed }: { y: number; seed: number }) {
  const bays = useMemo(() => Array.from({ length: COLS * 2 }, (_, i) => {
    const r = rnd(seed * 31 + i)
    return { col: i % COLS, row: Math.floor(i / COLS), state: r < 0.28 ? 'car' : r < 0.62 ? 'free' : 'idle' }
  }), [seed])
  return (
    <group position={[0, y, 0]}>
      <mesh>
        <boxGeometry args={[4, 0.07, 2.5]} />
        <meshStandardMaterial color="#14120c" metalness={0.6} roughness={0.35} transparent opacity={0.92} />
        <Edges color={GOLD} threshold={15} />
      </mesh>
      {bays.map(b => {
        const x = -1.64 + b.col * 0.47, z = b.row === 0 ? -0.78 : 0.78
        return (
          <group key={`${b.col}-${b.row}`} position={[x, 0.05, z]}>
            <mesh>
              <boxGeometry args={[0.36, 0.02, 0.62]} />
              <meshStandardMaterial color={b.state === 'free' ? GOLD : '#2a261b'} emissive={b.state === 'free' ? GOLD : '#000'} emissiveIntensity={b.state === 'free' ? 1.4 : 0} />
            </mesh>
            {b.state === 'car' && (
              <mesh position={[0, 0.1, 0]}>
                <boxGeometry args={[0.28, 0.16, 0.5]} />
                <meshStandardMaterial color="#8c8a82" metalness={0.8} roughness={0.25} />
                <Edges color="#d8d2c0" />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}

function Garage() {
  const root = useRef<Group>(null)
  const scan = useRef<Mesh>(null)
  const ring = useRef<Mesh>(null)
  useFrame((s, dt) => {
    if (root.current) root.current.rotation.y += dt * 0.18
    if (scan.current) scan.current.position.y = Math.sin(s.clock.elapsedTime * 0.7) * 1.35
    if (ring.current) ring.current.rotation.z += dt * 0.5
  })
  return (
    <Float speed={1.2} rotationIntensity={0.05} floatIntensity={0.3}>
      <group ref={root} rotation={[0.38, 0.5, 0]} scale={0.9} position={[0, -0.15, 0]}>
        {FLOORS.map((y, i) => <Floor key={y} y={y} seed={i + 1} />)}
        {[[-1.95, -1.2], [1.95, -1.2], [-1.95, 1.2], [1.95, 1.2]].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0, z]}><boxGeometry args={[0.07, 2.3, 0.07]} /><meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.6} /></mesh>
        ))}
        <mesh ref={scan}>
          <boxGeometry args={[4.1, 0.012, 2.6]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0.35} />
        </mesh>
        <mesh ref={ring} position={[0, 1.95, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.55, 0.035, 16, 64]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={1.2} />
        </mesh>
      </group>
    </Float>
  )
}

export default function GarageScene() {
  return (
    <Canvas camera={{ position: [0, 1.0, 8.2], fov: 40 }} dpr={[1, 1.75]}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 6, 3]} intensity={2.2} />
      <pointLight position={[-3, 2, 2]} intensity={6} color={GOLD} />
      <Garage />
      <Sparkles count={40} scale={[6, 4, 4]} size={2.2} speed={0.35} color={GOLD} />
      <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={1.9} minPolarAngle={1.1} />
    </Canvas>
  )
}
