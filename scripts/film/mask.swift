import Foundation; import Vision; import CoreImage; import AppKit
// mask.swift in.jpg out.png maxDim : RGBA cutout via on-device foreground instance mask
let a=CommandLine.arguments; let ctx=CIContext()
var img=CIImage(contentsOf:URL(fileURLWithPath:a[1]),options:[.applyOrientationProperty:true])!
let maxd=CGFloat(Double(a[3])!); let s=min(1,maxd/max(img.extent.width,img.extent.height))
if s<1 { img=img.applyingFilter("CILanczosScaleTransform",parameters:["inputScale":s]) }
img=img.transformed(by:CGAffineTransform(translationX:-img.extent.minX,y:-img.extent.minY))
let cg=ctx.createCGImage(img,from:img.extent.integral)!
let h=VNImageRequestHandler(cgImage:cg); let r=VNGenerateForegroundInstanceMaskRequest(); try h.perform([r])
guard let o=r.results?.first else { print("no subject"); exit(1) }
let pb=try o.generateScaledMaskForImage(forInstances:o.allInstances,from:h)
let m=CIImage(cvPixelBuffer:pb)
let mc=ctx.createCGImage(m,from:m.extent,format:.L8,colorSpace:CGColorSpace(name:CGColorSpace.linearGray)!)!
func save(_ i:CGImage,_ p:String){ let d=NSBitmapImageRep(cgImage:i).representation(using:.png,properties:[:])!; try! d.write(to:URL(fileURLWithPath:p)) }
save(mc,a[2]+".mask.png"); save(cg,a[2]+".rgb.png"); print(cg.width,cg.height,mc.width,mc.height)
