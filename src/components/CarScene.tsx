import { Canvas } from '@react-three/fiber'
import { Float, OrbitControls } from '@react-three/drei'

function CarModel() {
  return (
    <Float speed={1.5} rotationIntensity={0.13} floatIntensity={0.35}>
      <group scale={1.25} rotation={[0, 0.2, 0]}>
        <mesh position={[0, 0.12, 0]}><boxGeometry args={[2.3, 0.45, 1.05]} /><meshStandardMaterial color="#d9dedb" metalness={0.7} roughness={0.22} /></mesh>
        <mesh position={[0.05, 0.48, 0]}><boxGeometry args={[1.15, 0.48, 0.88]} /><meshStandardMaterial color="#737c7a" metalness={0.4} roughness={0.2} /></mesh>
        {[-0.72, 0.72].map(x => [-0.55, 0.55].map(z => (
          <mesh key={`${x}-${z}`} position={[x, -0.18, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.25, 0.25, 0.16, 32]} /><meshStandardMaterial color="#161616" metalness={0.2} /></mesh>
        )))}
      </group>
    </Float>
  )
}

export default function CarScene() {
  return (
    <Canvas camera={{ position: [3, 2.2, 4.2], fov: 42 }} dpr={[1, 1.75]}>
      <ambientLight intensity={1.3} />
      <directionalLight position={[4, 5, 3]} intensity={3} />
      <pointLight position={[-3, 2, -2]} intensity={2} color="#aaffd8" />
      <CarModel />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={1.2} maxPolarAngle={1.7} minPolarAngle={0.8} />
    </Canvas>
  )
}
