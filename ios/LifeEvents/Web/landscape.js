'use strict'
function paint(canvas, season = 'fall', small = false) {
  const app = document.getElementById('le-journal')
  const ctx = canvas.getContext('2d')
  const night =
    getComputedStyle(app).getPropertyValue('color-scheme').trim() === 'dark' ||
    (getComputedStyle(app).getPropertyValue('color-scheme').includes('light') &&
      getComputedStyle(app).getPropertyValue('color-scheme').includes('dark') &&
      matchMedia('(prefers-color-scheme: dark)').matches)
  const spring = season === 'spring',
    winter = season === 'winter',
    summer = season === 'summer',
    warm = !spring && !winter && !summer
  const ratio = Math.min(6.65, Math.max(1.85, canvas.clientWidth / Math.max(canvas.clientHeight, 1)))
  const W = small ? 480 : Math.round(ratio * 160),
    H = small ? 248 : 160
  canvas.width = W * 2
  canvas.height = H * 2
  const mobile = ratio < 4.15
  const scale = small ? 1.46 : mobile ? Math.min(1.05, ratio * 0.28) : Math.min(1, ratio / 6.15)
  ctx.setTransform(
    2 * scale,
    0,
    0,
    2 * scale,
    2 * (W - (small ? 866 : mobile ? 953 : 1024) * scale),
    2 * (H - 160 * scale),
  )
  let seed = warm ? 74 : spring ? 868 : winter ? 341 : 460
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  function fill(col) {
    ctx.fillStyle = col
    ctx.fill()
  }
  function dot(x, y, a, b, col, angle = 0) {
    ctx.beginPath()
    ctx.ellipse(x, y, a, b, angle, 0, 6.284)
    fill(col)
  }
  function rect(x, y, w, h, c) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function path(pts, c) {
    ctx.beginPath()
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
    fill(c)
  }
  function grad(y, y2, colors) {
    const g = ctx.createLinearGradient(0, y, 0, y2)
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
    return g
  }
  const sky = night
    ? ['#182b44', '#495e74', '#c17c70', '#ffb06d']
    : winter
      ? ['#a6cbc9', '#c3d9d7', '#f7e4d0', '#fae7c8']
      : warm
        ? ['#f3cdb0', '#ffdfb3', '#ffe5bb', '#ffdfac']
        : ['#a4ccce', '#c6dbcd', '#ffe3b6', '#ffdaab']
  rect(-500, -180, 1800, 430, grad(-12, 91, sky))
  const sx = small || !mobile ? 705 : 779,
    sy = small || !mobile ? 49 : 22
  const light = ctx.createRadialGradient(sx, sy, 7, sx, sy, 158)
  light.addColorStop(0, night ? '#fdc1978a' : '#fff5beee')
  light.addColorStop(1, '#fff3b400')
  rect(sx - 160, sy - 160, 320, 320, light)
  if (night)
    for (let j = 0; j < 90; j++) dot(320 + rand() * 710, rand() * 54 - 15, rand() * 0.8, 0.55, '#fffae4b0')
  for (let j = 0; j < 27; j++) {
    let x = 220 + rand() * 860,
      y = rand() * 68 - 13
    for (let i = 0; i < 16; i++)
      dot(
        x + rand() * 72,
        y + rand() * 5,
        rand() * 44,
        rand() * 1.35 + 0.15,
        night ? '#eedfc512' : '#fff8d934',
      )
  }
  dot(sx, sy, 20, 20, night ? '#ffe4b3' : '#fffddf')
  const layers = night
    ? ['#98696a', '#805a60', '#524855', '#344553', '#20333c', '#182c36']
    : winter
      ? ['#d3bba8', '#c5aea1', '#97a6a3', '#728f8d', '#3d6568', '#294e52']
      : warm
        ? ['#edb086', '#dd956d', '#bd755a', '#808063', '#486b5e', '#28524e']
        : ['#daa78b', '#c09e7c', '#939974', '#68836b', '#427164', '#2d574b']
  function ridge(points, color, rough = 1.4, flat = 132) {
    const list = []
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i],
        [x1, y1] = points[i + 1]
      for (let x = x0; x < x1; x += 1.35) {
        const f = (x - x0) / (x1 - x0)
        list.push([
          x,
          y0 +
            (y1 - y0) * f +
            rough *
              (rand() -
                0.5 +
                Math.sin(x * 0.17) / 3 +
                Math.sin(x * 0.052) * 0.66 +
                Math.cos(x * 0.412) * 0.15),
        ])
      }
    }
    path([...list, [1120, flat], [-100, flat]], color)
    return list
  }
  ridge(
    [
      [-100, 18],
      [359, 48],
      [478, 31],
      [505, 41],
      [537, 37],
      [616, 59],
      [637, 52],
      [660, 57],
      [696, 69],
      [763, 45],
      [783, 50],
      [840, 23],
      [895, 47],
      [1010, 20],
      [1120, 28],
    ],
    layers[0],
    1.9,
  )
  ridge(
    [
      [-100, 20],
      [390, 21],
      [472, 43],
      [502, 40],
      [577, 59],
      [605, 56],
      [667, 75],
      [750, 62],
      [805, 53],
      [846, 62],
      [871, 49],
      [911, 43],
      [958, 22],
      [1120, 10],
    ],
    layers[1],
    2,
  )
  ridge(
    [
      [-100, 19],
      [360, 41],
      [451, 59],
      [534, 53],
      [579, 63],
      [598, 71],
      [692, 85],
      [752, 65],
      [804, 74],
      [853, 55],
      [892, 52],
      [969, 27],
      [1120, 0],
    ],
    layers[2],
    1.6,
  )
  function pine(x, y, h, c) {
    const w = h * (0.126 + 0.085 * rand())
    rect(x - h * 0.015, y - h * 0.94, h * 0.03, h * 0.96, c)
    let left = [],
      right = []
    for (let i = 0; i < 17; i++) {
      let m = i / 17,
        t = y - h + h * m * 0.9,
        br = w * (0.19 + m * 0.84)
      for (const [line, sign] of [
        [left, -1],
        [right, 1],
      ]) {
        line.push(
          [x + br * sign * rand() * 0.54, t],
          [x + br * sign * (0.65 + rand() * 0.6), t + h * 0.08 * rand()],
          [x + br * sign * 0.69, t + h * 0.03],
        )
      }
    }
    path([[x, y - h], ...left, ...right.reverse()], c)
  }
  const l3 = ridge(
    [
      [-100, 21],
      [380, 25],
      [475, 63],
      [520, 62],
      [557, 75],
      [584, 76],
      [629, 84],
      [668, 89],
      [748, 83],
      [785, 82],
      [828, 72],
      [864, 71],
      [909, 50],
      [944, 54],
      [1003, 26],
      [1120, 21],
    ],
    layers[3],
    2.2,
  )
  for (const [x, y] of l3) if (rand() < 0.85) pine(x, y + 2, rand() * 6 + 1, layers[3])
  const l4 = ridge(
    [
      [-100, 17],
      [356, 44],
      [460, 63],
      [535, 76],
      [604, 94],
      [686, 99],
      [756, 91],
      [818, 87],
      [882, 67],
      [946, 50],
      [1052, 36],
      [1120, 31],
    ],
    layers[4],
    1.4,
  )
  for (const [x, y] of l4) if (rand() < 0.64) pine(x, y + 1, rand() * 10 + 1, layers[4])
  rect(
    -50,
    95,
    1200,
    120,
    grad(
      94,
      172,
      night ? ['#c6997d', '#796364', '#394759', '#233d4c'] : ['#fee0ae', '#ecc490', '#97ada1', '#33716e'],
    ),
  )
  for (let i = 0; i < 770; i++) {
    let x = 240 + rand() * 830,
      y = 96 + rand() * 65
    rect(x, y, 1 + rand() * (y - 88) * 0.51, rand() * 0.85, rand() < 0.51 ? '#fffbc452' : '#164d5329')
  }
  for (let j = 0; j < 100; j++) {
    let y = rand() * 62
    rect(
      sx + (rand() - 0.5) * (y + 26) - 5,
      95 + y,
      1 + rand() * 20,
      rand() * 0.95,
      night ? '#fbd4a39c' : '#fffbcbce',
    )
  }
  function bank(points, c, bottom) {
    path([...points, [points.at(-1)[0], bottom], [points[0][0], bottom]], c)
    for (let i = 0; i < points.length - 1; i++) {
      const [x, y] = points[i],
        [X, Y] = points[i + 1]
      for (let j = x; j < X; j += 1 + rand() * 3)
        pine(j, y + ((Y - y) * (j - x)) / (X - x) + 2, 2 + rand() * (bottom - y) * 0.9, c)
    }
  }
  bank(
    [
      [120, 44],
      [415, 59],
      [493, 85],
      [574, 101],
      [627, 105],
      [637, 107],
    ],
    layers[4],
    107,
  )
  bank(
    [
      [760, 104],
      [813, 97],
      [875, 86],
      [975, 69],
      [1110, 45],
    ],
    layers[4],
    104,
  )
  for (let i = 0; i < 150; i++) {
    const x = rand() < 0.5 ? 370 + rand() * 250 : 779 + rand() * 259
    rect(x, 106 + rand() * 14, rand() * 24, rand() * 0.88, night ? '#1e374368' : '#366c5d57')
  }
  const deep = night ? '#102630' : '#1e4946'
  bank(
    [
      [135, 40],
      [339, 68],
      [395, 89],
      [450, 105],
      [520, 117],
      [568, 121],
      [578, 125],
    ],
    layers[5],
    126,
  )
  bank(
    [
      [796, 124],
      [846, 115],
      [915, 95],
      [985, 64],
      [1120, 54],
    ],
    layers[5],
    125,
  )
  function maple(x, y, r, color, shine) {
    path(
      [
        [x - 1, y],
        [x + r * 0.08, y - r * 2.2],
        [x + 1.9, y],
      ],
      deep,
    )
    for (let j = 0; j < 27; j++) {
      const a = rand() * 6.284,
        d = Math.sqrt(rand()) * 0.74 * r,
        xx = x + d * Math.cos(a),
        yy = y - r * 1.51 + d * 1.1 * Math.sin(a)
      dot(xx, yy, r * 0.41, r * 0.4, color)
      for (let k = 0; k < 7; k++)
        dot(
          xx + (rand() - 0.5) * r * 0.9,
          yy + (rand() - 0.5) * r * 0.9,
          r * 0.15,
          r * 0.17,
          k < 4 && yy < y - r * 1.53 ? shine : color,
        )
    }
  }
  const leaves = night
    ? ['#774238', '#a35340', '#b36642', '#e29355']
    : warm
      ? ['#a4472c', '#ce632f', '#e68b34', '#f5b44b']
      : winter
        ? ['#628586', '#8dacaa', '#acc3bd', '#f2ece2']
        : spring
          ? ['#5c813f', '#91a05a', '#d08c79', '#fbd2b6']
          : ['#386448', '#5a863f', '#80a658', '#a1b85a']
  for (let i = 0; i < 17; i++)
    maple(858 + rand() * 163, 120 + rand() * 8, rand() * 16 + 5, ...leaves.slice(rand() > 0.5 ? 0 : 2))
  // A cottage on the shore
  rect(846, 106, 26, 12, night ? '#724032' : '#bc6037')
  path(
    [
      [872, 106],
      [880, 96],
      [889, 106],
      [889, 118],
      [872, 118],
    ],
    night ? '#b35f34' : '#ffce83',
  )
  path(
    [
      [841, 107],
      [850, 94],
      [881, 94],
      [872, 107],
    ],
    deep,
  )
  path(
    [
      [870, 107],
      [881, 93],
      [892, 107],
      [889, 107],
      [881, 97],
      [873, 107],
    ],
    deep,
  )
  rect(858, 90, 3, 9, deep)
  for (let j = 0; j < 3; j++) rect(849 + 7 * j, 110, 3, 4, '#ffe19a')
  rect(878, 106, 5, 6, '#fff5b2')
  rect(863, 113, 5, 5, '#3b3430')
  for (let i = 0; i < 45; i++)
    dot(860 + Math.sin(i / 10) * 4 + rand() * 4, 89 - i * 0.53, 1 + rand() * 3, rand() * 2, '#fff2cd1a')
  path(
    [
      [714, 161],
      [829, 128],
      [892, 117],
      [951, 93],
      [1036, 86],
      [1066, 183],
    ],
    deep,
  )
  path(
    [
      [106, 175],
      [119, 78],
      [421, 108],
      [541, 144],
      [654, 162],
    ],
    deep,
  )
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 16; i++) {
      const x = k ? 915 + rand() * 144 : 296 + rand() * 184
      pine(x, 151 + rand() * 30, 60 + rand() * 99, k ? deep : layers[5])
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = 812 + rand() * 203
    const t = rand() < 0.65 ? 0 : 2
    maple(x, 184, 7 + rand() * 22, leaves[t], leaves[t + 1])
  }
  for (let j = 0; j < 8; j++)
    maple(376 + rand() * 133, 182, rand() * 21 + 10, ...leaves.slice(rand() > 0.4 ? 0 : 2))
  pine(914, 177, 99, deep)
  pine(894, 172, 85, deep)
  pine(953, 163, 133, deep)
  pine(465, 171, 92, deep)
  pine(496, 166, 66, deep)
  pine(537, 178, 47, deep)
  for (const [x, y, s] of mobile
    ? [
        [851, -9, 1.11],
        [822, 2, 0.76],
        [867, -22, 0.8],
        [882, -10, 0.74],
      ]
    : [
        [620, 27, 1.05],
        [599, 34, 0.72],
        [638, 18, 0.75],
        [657, 29, 0.54],
      ]) {
    ctx.strokeStyle = night ? '#322e35' : '#594233'
    ctx.lineWidth = 1.18 * s
    ctx.beginPath()
    ctx.moveTo(x - 7 * s, y - 2 * s)
    ctx.quadraticCurveTo(x - 2 * s, y - 2 * s, x, y + s * 2)
    ctx.quadraticCurveTo(x + s * 1.8, y - 3 * s, x + s * 6, y - 4 * s)
    ctx.stroke()
  }
  const grain = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < grain.data.length; i += 4) {
    const value = (rand() + rand() - 1) * 14
    grain.data[i] += value
    grain.data[i + 1] += value
    grain.data[i + 2] += value
  }
  ctx.putImageData(grain, 0, 0)
}
