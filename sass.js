const sass = require('sass')
const fs = require('node:fs')
const path = require('node:path')
const pkg = require('./package.json')

// Configs
const configs = {
  name: `${pkg.name}`,
  files: ['main.scss'],
  pathIn: 'src/scss',
  pathOut: 'docs/css',
  minify: true,
  sourceMap: true
}

// Banner
const banner = `/*! ${configs.name ? configs.name : pkg.name} v${
  pkg.version
} | (c) ${new Date().getFullYear()} ${pkg.author.name} | ${
  pkg.license
} License | ${pkg.repository.url} */`

const writeFile = function (pathOut, fileName, fileData, printBanner = true) {
  fs.mkdirSync(pathOut, { recursive: true })
  const outPath = path.join(pathOut, fileName)
  const content = printBanner ? `${banner}\n${fileData}` : fileData
  fs.writeFileSync(outPath, content, 'utf8')
  console.log(`Compiled ${outPath}`)
}

const parseSass = function (file, minify = false) {
  const filename = `${file.slice(0, file.length - 5)}${
    minify ? '.min' : ''
  }.css`
  const result = sass.compile(path.join(configs.pathIn, file), {
    sourceMap: configs.sourceMap,
    sourceMapIncludeSources: configs.sourceMap,
    style: minify ? 'compressed' : 'expanded',
    silenceDeprecations: ['import']
  })

  const css =
    configs.sourceMap && result.sourceMap
      ? `${result.css}\n/*# sourceMappingURL=${filename}.map */\n`
      : result.css

  writeFile(configs.pathOut, filename, css)

  if (configs.sourceMap && result.sourceMap) {
    writeFile(
      configs.pathOut,
      `${filename}.map`,
      JSON.stringify(result.sourceMap),
      false
    )
  }
}

configs.files.forEach(function (file) {
  parseSass(file)
  if (configs.minify) {
    parseSass(file, true)
  }
})
