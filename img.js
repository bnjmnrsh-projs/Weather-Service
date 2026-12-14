const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')

const pathIn = 'src/img'
const pathOut = 'docs/img'

const optimizeImages = async function () {
  fs.mkdirSync(pathOut, { recursive: true })
  const entries = fs.readdirSync(pathIn, { withFileTypes: true })

  for (const entry of entries) {
    if (!entry.isFile()) continue
    const srcPath = path.join(pathIn, entry.name)
    const destPath = path.join(pathOut, entry.name)
    const ext = path.extname(entry.name).toLowerCase()

    if (ext === '.png') {
      await sharp(srcPath)
        .png({ compressionLevel: 9, palette: true })
        .toFile(destPath)
    } else if (ext === '.jpg' || ext === '.jpeg') {
      await sharp(srcPath).jpeg({ quality: 80, mozjpeg: true }).toFile(destPath)
    } else {
      fs.copyFileSync(srcPath, destPath)
    }
    console.log(`Processed ${destPath}`)
  }
}

optimizeImages().catch((err) => {
  console.error(err)
  process.exit(1)
})
