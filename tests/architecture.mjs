/**
 * 集中式架构约束回归。
 *
 * 静态站没有 include/构建期强校验，这里用少量断言守住“不可漂移”的架构底线：
 * 本地 Three.js、零 CDN、旧 SDK/appId 路径保留、2D 主干存在、3D 命令面板已登记。
 * 不再把这些约束散落在 74 个几何行为测试里——那些文件只测“算得对不对”。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('  ✗ ' + msg); }
}

// 1. 3D 画板必须引用本地 Three.js，不得走 CDN
const board3d = read('board3d.html');
ok(board3d.includes('"three": "./libs/three/three.module.min.js"'), 'board3d.html 使用本地 Three.js importmap');
ok(!/https?:\/\/[^"']*three(\.module)?(\.min)?\.js/.test(board3d), 'board3d.html 无 CDN three 引用');

// 2. 导航/页脚一致性由 tools/check-shell.mjs 负责；这里只守住核心链接集合
for (const p of ['index.html', 'quickstart.html', 'templates.html', 'files.html', 'about.html']) {
  const html = read(p);
  ok(html.includes('/quickstart.html') && html.includes('/templates.html') && html.includes('/about.html'), `${p} 含核心导航链接`);
}

// 3. 旧 SDK / appId 路径保留（硬约束，绝不删除）
ok(read('js/editor.js').includes('@dajiaoai/algeo-sdk'), 'editor.js 仍 import 大角 SDK');
ok(read('js/editor.js').includes('CFG.appId'), 'editor.js 保留 appId 逻辑');
ok(read('js/config.js').includes('appId'), 'config.js 保留 appId 配置');
ok(read('editor.html').includes('js/editor.js'), 'editor.html 旧路径仍在');

// 4. 2D 主干存在
ok(read('js/board.js').includes('aiSend'), 'board.js 保留 aiSend');
ok(read('js/executor.js').includes('export function createExecutor'), 'executor.js 导出 createExecutor');
ok(read('ai/board-backend.js').includes('BOARD_SYSTEM_PROMPT') && read('ai/board-backend.js').includes('resolveBoardMode'), '后端 2D 主干与模式分派仍在');

// 5. 3D 命令面板已登记（核心命令在册）
ok(board3d.includes('b3dCmdPalette'), 'board3d.html 含命令面板');
for (const op of ['add3d', 'sectioncuboid3d', 'skewline3d', 'transform3d', 'centroid3d', 'sectionplatonic3d', 'greatcircle3d', 'sphericaltriangle3d', 'planeplane3d', 'threeview3d', 'bisectorplane3d', 'deguatetrahedron3d', 'threeperp3d', 'tetrahedronvolume3d', 'tetrahedronortho3d', 'cubeballs3d', 'medialtetrahedron3d', 'tetraballs3d', 'exsphere3d', 'prismatoid3d', 'icoballs3d', 'dodecaballs3d', 'dualpolyhedron3d', 'surfacepath3d', 'cylunfold3d', 'coneunfold3d', 'inscribedtetra3d', 'varignon3d', 'frustunfold3d', 'disphenoid3d', 'platonicdihedral3d', 'apollonius3d', 'zuhengsector3d', 'archimedes3d', 'paraboloid3d', 'pappus3d', 'steinmetz3d', 'tricylinder3d', 'spherezone3d', 'dandelin3d', 'dandelinhyper3d', 'dandelinpara3d', 'viviani3d', 'loxodrome3d', 'conicdirectrix3d', 'torusknot3d', 'helicoid3d', 'catenoid3d', 'mobius3d', 'hyperboloid3d', 'hyperbolicparaboloid3d', 'enneper3d', 'pseudosphere3d', 'twohyperboloid3d', 'dini3d', 'kleinbottle3d', 'romansurface3d', 'scherk3d', 'scherk2nd3d', 'cleliacurve3d', 'villarceau3d', 'toruslink3d', 'conjugateenneper3d', 'boysurface3d', 'crosscap3d', 'torusgeodesic3d', 'torusgeodesiclink3d', 'whitneyumbrella3d', 'unduloid3d', 'nodoid3d', 'bour3d', 'dupincyclide3d', 'pluckerconoid3d', 'cayleyruledcubic3d', 'wallisconicaledge3d', 'bohemiandome3d', 'monkeysaddle3d', 'tesseract3d', 'sixteencell3d', 'twentyfourcell3d', 'sixhundredcell3d', 'onehundredtwentycell3d', 'clebschcubic3d', 'hopffibration3d', 'pentachoron3d', 'darbouxcyclide3d', 'kusner3d', 'henneberg3d']) {
  ok(board3d.includes(`n:'${op}'`), `命令面板登记 ${op}`);
}

// 6. 3D 命令注册表（行为层）包含全部 142 条且冻结
const { BOARD3D_ALL_CMDS, COMPLETE_PREFIXES } = await import('../js/board3d-executor.js');
ok(Object.isFrozen(BOARD3D_ALL_CMDS) && BOARD3D_ALL_CMDS.length === 145 && BOARD3D_ALL_CMDS[144] === 'henneberg3d' && BOARD3D_ALL_CMDS[143] === 'kusner3d' && BOARD3D_ALL_CMDS[142] === 'darbouxcyclide3d' && BOARD3D_ALL_CMDS[141] === 'pentachoron3d' && BOARD3D_ALL_CMDS[140] === 'hopffibration3d' && BOARD3D_ALL_CMDS[139] === 'clebschcubic3d' && BOARD3D_ALL_CMDS[138] === 'onehundredtwentycell3d' && BOARD3D_ALL_CMDS[137] === 'sixhundredcell3d' && BOARD3D_ALL_CMDS[136] === 'twentyfourcell3d' && BOARD3D_ALL_CMDS[135] === 'sixteencell3d' && BOARD3D_ALL_CMDS[134] === 'tesseract3d' && BOARD3D_ALL_CMDS[133] === 'monkeysaddle3d' && BOARD3D_ALL_CMDS[132] === 'bohemiandome3d' && BOARD3D_ALL_CMDS[131] === 'wallisconicaledge3d' && BOARD3D_ALL_CMDS[130] === 'cayleyruledcubic3d' && BOARD3D_ALL_CMDS[129] === 'pluckerconoid3d' && BOARD3D_ALL_CMDS[128] === 'dupincyclide3d' && BOARD3D_ALL_CMDS[127] === 'bour3d' && BOARD3D_ALL_CMDS[126] === 'nodoid3d' && BOARD3D_ALL_CMDS[125] === 'unduloid3d' && BOARD3D_ALL_CMDS[124] === 'whitneyumbrella3d' && BOARD3D_ALL_CMDS[123] === 'torusgeodesiclink3d' && BOARD3D_ALL_CMDS[122] === 'torusgeodesic3d' && BOARD3D_ALL_CMDS[121] === 'crosscap3d' && BOARD3D_ALL_CMDS[120] === 'boysurface3d' && BOARD3D_ALL_CMDS[119] === 'conjugateenneper3d' && BOARD3D_ALL_CMDS[118] === 'toruslink3d' && BOARD3D_ALL_CMDS[117] === 'villarceau3d' && BOARD3D_ALL_CMDS[116] === 'cleliacurve3d' && BOARD3D_ALL_CMDS[115] === 'scherk2nd3d' && BOARD3D_ALL_CMDS[114] === 'scherk3d' && BOARD3D_ALL_CMDS[113] === 'romansurface3d' && BOARD3D_ALL_CMDS[112] === 'kleinbottle3d' && BOARD3D_ALL_CMDS[111] === 'dini3d', 'BOARD3D_ALL_CMDS 冻结且 137 条，末条为 twentyfourcell3d');
ok(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES.every(Object.isFrozen), 'COMPLETE_PREFIXES 46 个快照均冻结');
ok(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, '命令注册表无重复');

console.log(`\n架构约束：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
