import AppKit
import SceneKit
import Metal
import simd

let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
let preview = CommandLine.arguments.contains("--preview")
let frameCount = preview ? 1 : 24
let pi = Double.pi
func v(_ x: Double, _ y: Double, _ z: Double) -> SIMD3<Float> { SIMD3(Float(x), Float(y), Float(z)) }
func c(_ hex: UInt32) -> NSColor {
    NSColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
}
func material(_ hex: UInt32) -> SCNMaterial {
    let m = SCNMaterial()
    m.diffuse.contents = c(hex)
    m.lightingModel = .lambert
    m.specular.contents = NSColor.black
    return m
}
let blue = material(0x2362A2), navy = material(0x263447), skin = material(0xE9AE7C)
let olive = material(0x6C8A2E), oliveLight = material(0x88A53B), oliveDark = material(0x465F24)
let orange = material(0xEF6945), brown = material(0x956437), sole = material(0x333A38)
let gray = material(0xA3AAA7), grayDark = material(0x59615E), black = material(0x282A27)
let cyan = material(0x80CAE4)

func roundedSole() -> SCNGeometry {
    let outline = NSBezierPath()
    outline.move(to: NSPoint(x: -0.048, y: -0.092))
    outline.curve(to: NSPoint(x: -0.088, y: -0.035), controlPoint1: NSPoint(x: -0.079, y: -0.092), controlPoint2: NSPoint(x: -0.088, y: -0.074))
    outline.curve(to: NSPoint(x: -0.088, y: 0.157), controlPoint1: NSPoint(x: -0.088, y: 0.035), controlPoint2: NSPoint(x: -0.099, y: 0.106))
    outline.curve(to: NSPoint(x: 0.0, y: 0.234), controlPoint1: NSPoint(x: -0.081, y: 0.207), controlPoint2: NSPoint(x: -0.044, y: 0.234))
    outline.curve(to: NSPoint(x: 0.088, y: 0.157), controlPoint1: NSPoint(x: 0.044, y: 0.234), controlPoint2: NSPoint(x: 0.081, y: 0.207))
    outline.curve(to: NSPoint(x: 0.088, y: -0.035), controlPoint1: NSPoint(x: 0.099, y: 0.106), controlPoint2: NSPoint(x: 0.088, y: 0.035))
    outline.curve(to: NSPoint(x: 0.048, y: -0.092), controlPoint1: NSPoint(x: 0.088, y: -0.074), controlPoint2: NSPoint(x: 0.079, y: -0.092))
    outline.close()
    let shape = SCNShape(path: outline, extrusionDepth: 0.027)
    shape.chamferRadius = 0.005
    shape.materials = [sole]
    return shape
}

func flatMesh(_ triangles: [[SIMD3<Float>]], _ mat: SCNMaterial) -> SCNGeometry {
    var positions = [SCNVector3](), normals = [SCNVector3]()
    for t in triangles {
        let normal = simd_normalize(simd_cross(t[1] - t[0], t[2] - t[0]))
        for p in t { positions.append(SCNVector3(p)); normals.append(SCNVector3(normal)) }
    }
    let indices = Array(0..<Int32(positions.count))
    let mesh = SCNGeometry(sources: [SCNGeometrySource(vertices: positions), SCNGeometrySource(normals: normals)], elements: [SCNGeometryElement(indices: indices, primitiveType: .triangles)])
    mesh.materials = [mat]
    return mesh
}
func ellipsoid(_ rx: Double, _ ry: Double, _ rz: Double, _ mat: SCNMaterial, rings: Int = 7, sides: Int = 12) -> SCNGeometry {
    var triangles = [[SIMD3<Float>]]()
    func point(_ i: Int, _ j: Int) -> SIMD3<Float> {
        let a = pi * Double(i) / Double(rings), b = 2 * pi * Double(j) / Double(sides)
        return v(rx * sin(a) * cos(b), ry * cos(a), rz * sin(a) * sin(b))
    }
    for i in 0..<rings { for j in 0..<sides {
        let a = point(i, j), b = point(i + 1, j), cc = point(i + 1, j + 1), d = point(i, j + 1)
        if i != 0 { triangles.append([a, d, b]) }
        if i != rings - 1 { triangles.append([b, d, cc]) }
    }}
    return flatMesh(triangles, mat)
}
func frustum(_ length: Double, _ top: Double, _ bottom: Double, _ mat: SCNMaterial, sides: Int = 8) -> SCNGeometry {
    var triangles = [[SIMD3<Float>]]()
    for j in 0..<sides {
        let a = 2 * pi * Double(j) / Double(sides), b = 2 * pi * Double(j + 1) / Double(sides)
        let p = v(bottom * cos(a), -length / 2, bottom * sin(a))
        let q = v(top * cos(a), length / 2, top * sin(a))
        let r = v(top * cos(b), length / 2, top * sin(b))
        let s = v(bottom * cos(b), -length / 2, bottom * sin(b))
        triangles += [[p, q, r], [p, r, s], [v(0, length / 2, 0), r, q], [v(0, -length / 2, 0), p, s]]
    }
    return flatMesh(triangles, mat)
}
@discardableResult func add(_ geometry: SCNGeometry, to parent: SCNNode, at p: SIMD3<Float>) -> SCNNode {
    let node = SCNNode(geometry: geometry)
    node.simdPosition = p
    parent.addChildNode(node)
    return node
}
@discardableResult func box(_ w: Double, _ h: Double, _ d: Double, _ mat: SCNMaterial, _ parent: SCNNode, _ p: SIMD3<Float>, round: Double = 0.025) -> SCNNode {
    let geo = SCNBox(width: w, height: h, length: d, chamferRadius: min(round, min(w, min(h, d)) / 3))
    geo.chamferSegmentCount = 1
    geo.materials = [mat]
    return add(geo, to: parent, at: p)
}
@discardableResult func segment(_ a: SIMD3<Float>, _ b: SIMD3<Float>, _ top: Double, _ bottom: Double, _ mat: SCNMaterial, _ parent: SCNNode) -> SCNNode {
    let delta = b - a
    let n = add(frustum(Double(simd_length(delta)), top, bottom, mat), to: parent, at: (a + b) / 2)
    // The top of the mesh belongs to joint a, the bottom to joint b.
    n.simdOrientation = simd_quatf(from: SIMD3<Float>(0, 1, 0), to: simd_normalize(a - b))
    return n
}

let scene = SCNScene()
scene.background.contents = NSColor.clear
scene.lightingEnvironment.intensity = 0
let actor = SCNNode()
scene.rootNode.addChildNode(actor)
let torso = SCNNode()
actor.addChildNode(torso)
add(ellipsoid(0.238, 0.325, 0.153, blue, rings: 9, sides: 16), to: torso, at: v(0, 0.33, 0.025))
add(ellipsoid(0.205, 0.145, 0.145, navy, rings: 7, sides: 12), to: torso, at: v(0, -0.02, 0))
box(0.41, 0.055, 0.29, oliveDark, torso, v(0, 0.065, 0))
add(frustum(0.12, 0.075, 0.085, skin), to: torso, at: v(0, 0.68, 0.04))
add(ellipsoid(0.164, 0.205, 0.17, skin), to: torso, at: v(0, 0.86, 0.065))
add(ellipsoid(0.167, 0.16, 0.165, black), to: torso, at: v(0, 0.905, 0.012))
add(ellipsoid(0.07, 0.13, 0.12, skin), to: torso, at: v(0, 0.84, 0.15))
for side in [-1.0, 1.0] {
    add(ellipsoid(0.035, 0.055, 0.035, skin, rings: 5, sides: 8), to: torso, at: v(side * 0.16, 0.845, 0.05))
}
add(ellipsoid(0.183, 0.125, 0.187, orange, rings: 5), to: torso, at: v(0, 1.005, 0.055))
box(0.31, 0.027, 0.23, orange, torso, v(0, 0.98, 0.23), round: 0.01)
box(0.10, 0.037, 0.014, oliveDark, torso, v(0, 0.972, -0.125), round: 0.004)
// Backpack sits on the same torso throughout the animation.
let pack = SCNNode()
pack.simdPosition = v(0, 0.11, 0)
torso.addChildNode(pack)
box(0.52, 0.68, 0.31, olive, pack, v(0, 0.38, -0.265), round: 0.07)
box(0.56, 0.18, 0.35, oliveLight, pack, v(0, 0.70, -0.28), round: 0.05)
box(0.32, 0.28, 0.09, oliveLight, pack, v(0, 0.24, -0.46), round: 0.03)
box(0.34, 0.055, 0.105, olive, pack, v(0, 0.40, -0.465), round: 0.01)
for x in [-0.18, 0.18] {
    box(0.035, 0.29, 0.021, orange, pack, v(x, 0.55, -0.461), round: 0.005)
    box(0.052, 0.052, 0.03, grayDark, pack, v(x, 0.57, -0.48), round: 0.004)
    box(0.05, 0.50, 0.035, oliveLight, torso, v(x, 0.34, 0.182), round: 0.01)
}
let roll = add(frustum(0.63, 0.108, 0.108, gray, sides: 16), to: pack, at: v(0, -0.015, -0.33))
roll.simdEulerAngles.z = Float(pi / 2)
for x in [-0.18, 0.18] {
    let band = add(frustum(0.042, 0.112, 0.112, grayDark, sides: 16), to: pack, at: v(x, -0.015, -0.33))
    band.simdEulerAngles.z = Float(pi / 2)
}
for x in [-0.32, 0.32] {
    let end = add(frustum(0.006, 0.077, 0.077, grayDark, sides: 16), to: pack, at: v(x, -0.015, -0.33))
    end.simdEulerAngles.z = Float(pi / 2)
}
add(frustum(0.25, 0.055, 0.065, cyan, sides: 10), to: pack, at: v(-0.315, 0.31, -0.23))
add(frustum(0.045, 0.037, 0.037, blue), to: pack, at: v(-0.315, 0.458, -0.23))
box(0.13, 0.16, 0.14, oliveDark, pack, v(-0.31, 0.19, -0.23), round: 0.02)

let moving = SCNNode()
actor.addChildNode(moving)
let camera = SCNNode()
camera.camera = SCNCamera()
camera.camera!.usesOrthographicProjection = true
camera.camera!.orthographicScale = 1.4
camera.camera!.zNear = 0.01
camera.camera!.zFar = 100
camera.position = SCNVector3(-5, 4.8, -6)
camera.look(at: SCNVector3(0, 1.05, 0))
scene.rootNode.addChildNode(camera)
let ambient = SCNNode()
ambient.light = SCNLight()
ambient.light!.type = .ambient
ambient.light!.color = c(0xE7F0FF)
ambient.light!.intensity = 430
scene.rootNode.addChildNode(ambient)
let key = SCNNode()
key.light = SCNLight()
key.light!.type = .directional
key.light!.color = c(0xFFF2DA)
key.light!.intensity = 1050
key.position = SCNVector3(-3, 7, -4)
key.look(at: SCNVector3(0, 1, 0))
scene.rootNode.addChildNode(key)
let renderer = SCNRenderer(device: MTLCreateSystemDefaultDevice(), options: nil)
renderer.scene = scene
renderer.pointOfView = camera
renderer.autoenablesDefaultLighting = false
renderer.isJitteringEnabled = false

let upperLength = 0.46, lowerLength = 0.45
var maxError = 0.0
var elbowPositions = [[Double]]()
var elbowBends = [Double]()
var wristPositions = [[Double]]()
func pose(_ phase: Double) {
    moving.childNodes.forEach { $0.removeFromParentNode() }
    let bob = 0.009 * cos(4 * pi * phase)
    let hipHeight = 0.982 + bob
    torso.simdPosition = v(0, hipHeight, 0.01)
    torso.simdEulerAngles.x = 0.105
    torso.simdEulerAngles.y = Float(0.052 * sin(2 * pi * phase))
    torso.simdEulerAngles.z = Float(0.014 * sin(2 * pi * phase))
    for leg in 0..<2 {
        let side = leg == 0 ? -1.0 : 1.0
        let p = (phase + Double(leg) * 0.5).truncatingRemainder(dividingBy: 1)
        let stride = 0.34
        var z = 0.0, lift = 0.0, footAngle = 0.0
        if p < 0.6 {
            z = stride * (0.5 - p / 0.6)
            if p > 0.45 {
                let u = (p - 0.45) / 0.15
                footAngle = 0.24 * u * u * (3 - 2 * u)
                lift = 0.215 * sin(footAngle) - 0.126 * (1 - cos(footAngle))
            }
        } else {
            let u = (p - 0.6) / 0.4
            z = stride * (-0.5 + u * u * (3 - 2 * u))
            let heelRise = 0.215 * sin(0.24) - 0.126 * (1 - cos(0.24))
            lift = 0.14 * sin(pi * u) + heelRise * (1 - u)
            footAngle = 0.24 * (1 - u) * (1 - u)
        }
        let hip = v(side * 0.125, hipHeight, 0.01)
        let ankle = v(side * 0.125, 0.125 + 0.06 * z + lift, z)
        let dy = Double(ankle.y - hip.y), dz = Double(ankle.z - hip.z)
        let distance = sqrt(dy * dy + dz * dz)
        precondition(distance < upperLength + lowerLength, "Unreachable ankle target")
        let along = (upperLength * upperLength - lowerLength * lowerLength + distance * distance) / (2 * distance)
        let bend = sqrt(max(0, upperLength * upperLength - along * along))
        let knee = v(side * 0.125, Double(hip.y) + dy / distance * along + dz / distance * bend, Double(hip.z) + dz / distance * along - dy / distance * bend)
        maxError = max(maxError, abs(Double(simd_length(knee - hip)) - upperLength), abs(Double(simd_length(ankle - knee)) - lowerLength))
        // Full-length tapered trousers with a rounded cloth-covered knee.
        segment(hip, knee, 0.108, 0.082, navy, moving)
        add(ellipsoid(0.083, 0.088, 0.083, navy, rings: 7, sides: 12), to: moving, at: knee)
        segment(knee, ankle + simd_normalize(knee - ankle) * 0.065, 0.083, 0.064, navy, moving)
        let hemTop = ankle + simd_normalize(knee - ankle) * 0.13
        let hemBottom = ankle + simd_normalize(knee - ankle) * 0.065
        segment(hemTop, hemBottom, 0.066, 0.067, navy, moving)
        let foot = SCNNode()
        foot.simdPosition = ankle
        foot.simdEulerAngles.x = Float(footAngle)
        moving.addChildNode(foot)
        // Anatomical boot silhouette: rounded heel, instep, toe, and outsole.
        add(ellipsoid(0.084, 0.068, 0.168, brown, rings: 9, sides: 18), to: foot, at: v(0, -0.038, 0.066))
        add(ellipsoid(0.068, 0.095, 0.084, brown, rings: 9, sides: 16), to: foot, at: v(0, 0.022, -0.025))
        add(ellipsoid(0.056, 0.042, 0.102, brown, rings: 7, sides: 14), to: foot, at: v(0, 0.019, 0.058))
        let outsole = add(roundedSole(), to: foot, at: v(0, -0.094, 0))
        outsole.simdEulerAngles.x = Float(pi / 2)
        for zz in [0.025, 0.058, 0.091] {
            segment(v(-0.037, 0.056, zz - 0.009), v(0.037, 0.056, zz + 0.009), 0.0035, 0.0035, grayDark, foot)
        }
        // Shoulder leads; flexing elbow and relaxed wrist follow with a phase lag.
        let swing = -0.36 * cos(2 * pi * p)
        let elbowBend = 0.98 + 0.24 * sin(2 * pi * p - 0.35)
        let shoulderLocal = v(side * 0.305, 0.56, 0.045)
        let shoulder = torso.simdConvertPosition(shoulderLocal, to: actor)
        let elbow = shoulder + v(side * 0.035, -0.30 * cos(swing), 0.30 * sin(swing))
        let wrist = elbow + v(side * 0.012, -0.28 * cos(swing + elbowBend), 0.28 * sin(swing + elbowBend))
        add(ellipsoid(0.087, 0.095, 0.087, blue, rings: 5, sides: 8), to: moving, at: shoulder)
        segment(shoulder, elbow, 0.088, 0.065, blue, moving)
        add(ellipsoid(0.065, 0.065, 0.065, blue, rings: 5, sides: 8), to: moving, at: elbow)
        segment(elbow, wrist, 0.066, 0.046, blue, moving)
        segment(wrist - simd_normalize(wrist - elbow) * 0.035, wrist, 0.05, 0.05, navy, moving)
        let forearmDirection = simd_normalize(wrist - elbow)
        let hand = add(ellipsoid(0.043, 0.068, 0.039, skin, rings: 7, sides: 12), to: moving, at: wrist + forearmDirection * 0.05 + v(0, -0.012, 0))
        hand.simdOrientation = simd_quatf(from: SIMD3<Float>(0, -1, 0), to: simd_normalize(forearmDirection + v(0, -0.12, 0)))
        let flex = acos(max(-1, min(1, Double(simd_dot(simd_normalize(elbow - shoulder), forearmDirection))))) * 180 / pi
        elbowBends.append(flex)
        if leg == 0 {
            elbowPositions.append([Double(elbow.x), Double(elbow.y), Double(elbow.z)])
            wristPositions.append([Double(wrist.x), Double(wrist.y), Double(wrist.z)])
        }
    }
}

for frame in 0..<frameCount {
    autoreleasepool {
        pose(Double(frame) / 24)
        SCNTransaction.flush()
        let image = renderer.snapshot(atTime: Double(frame) / 20, with: CGSize(width: 512, height: 640), antialiasingMode: .multisampling4X)
        let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
        let name = String(format: "rig-%02d.png", frame)
        try! bitmap.representation(using: .png, properties: [:])!.write(to: output.appendingPathComponent(name))
    }
}
let metrics: [String: Any] = ["frames": frameCount, "maxLegLengthError": maxError, "leftElbowPositions": elbowPositions, "leftWristPositions": wristPositions, "elbowBendDegrees": elbowBends, "gaitPeriodSeconds": 1.2, "armSwingDegrees": 41.25, "trousers": "full-length", "bootShape": "rounded outline and ellipsoid upper"]
try JSONSerialization.data(withJSONObject: metrics, options: [.prettyPrinted, .sortedKeys]).write(to: output.appendingPathComponent("rig-metrics.json"))
print("Rendered \(frameCount) rigged frames. Maximum leg length error: \(maxError)")
