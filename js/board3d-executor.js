/**
 * 立体画板 AI 命令执行器（路线B）
 *
 * 与 js/executor.js（2D / JSXGraph 命令协议）完全平行、互不引用：
 *   - 本文件只认 3D 命令（add3d / label3d / update3d / remove3d / clear3d / view3d / reset3d / measure3d / transform3d）；
 *   - 不 import three、不碰 DOM，是**纯函数**，因此可在 Node 无头环境直接回归；
 *   - 所有画板副作用通过注入的 api 完成（由 js/board3d.js 的 board3dApi 提供）。
 *
 * 命令 -> 对象模型映射：add3d 产出的 obj 结构就是 board3d.js 的持久化对象
 *   { id, type, text, color, opacity, pos:[x,y,z], rot:[x,y,z], scale:[x,y,z], p:{几何参数} }
 *   type 白名单与 board3d.js 的 SHAPE_DEFS 一一对应；几何参数缺省值由 board3d.js 补齐
 *   （本文件只校验键名合法性，不复制一份默认值，避免两处漂移）。
 *
 * 2026-11-14 增量：新增只读量测命令 measure3d（距离 / 夹角 / 中点），
 * 语义在 js/board3d-measure.js；既有 7 条命令的白名单 BOARD3D_OPS 保持不变，
 * 扩展命令单独成组，以免与共享文件 ai/board-prompt.js 的既有协议一致性断言冲突。
 */

import { resolveMeasure3D, measureToLabelSpec } from './board3d-measure.js';
import { resolveTransform3D, resolveTransform3DBatch } from './board3d-transform.js';
import { resolveDuplicate3D, resolveRadial3D, resolveMirror3D, resolveGrid3D } from './board3d-duplicate.js';
import { resolveAlign3D, resolveAlign3DMultiAxis } from './board3d-align.js';
import { resolveHelix3D } from './board3d-helix.js';
import { resolveBezier3D } from './board3d-bezier.js';
import { resolveArc3D } from './board3d-arc.js';
import { resolvePolyhedron3D } from './board3d-polyhedron.js';
import { resolveRevolve3D } from './board3d-revolve.js';
import { resolveTorus3D } from './board3d-torus.js';
import { resolveEllipsoid3D } from './board3d-ellipsoid.js';
import { resolveCapsule3D } from './board3d-capsule.js';
import { resolveTube3D } from './board3d-tube.js';
import { resolvePrism3D } from './board3d-prism.js';
import { resolvePyramid3D } from './board3d-pyramid.js';
import { resolveFrustum3D } from './board3d-frustum.js';
import { resolveVector3D } from './board3d-vector.js';
import { resolveCone3D } from './board3d-cone.js';
import { resolveCylinder3D } from './board3d-cylinder.js';
import { resolvePlane3D } from './board3d-plane.js';
import { resolveConefrustum3D } from './board3d-conefrustum.js';
import { resolveDihedral3D } from './board3d-dihedral.js';
import { resolveLineplane3D } from './board3d-lineplane.js';
import { resolvePointplane3D } from './board3d-pointplane.js';
import { resolveSkewline3D } from './board3d-skewline.js';
import { resolveLineangle3D } from './board3d-lineangle.js';
import { resolvePointline3D } from './board3d-pointline.js';
import { resolveRelation3D } from './board3d-relation.js';
import { resolveCircumsphere3D } from './board3d-circumsphere.js';
import { resolveInsphere3D } from './board3d-insphere.js';
import { resolveEuler3D } from './board3d-euler.js';
import { resolveCentroid3D } from './board3d-centroid.js';
import { resolveSolidmetrics3D } from './board3d-solidmetrics.js';
import { resolveSectionsphere3D } from './board3d-sectionsphere.js';
import { resolveCircumcircle3D } from './board3d-circumcircle.js';
import { resolveSphericalcap3D } from './board3d-sphericalcap.js';
import { resolveSpheresector3D } from './board3d-spheresector.js';
import { resolveSphericalwedge3D } from './board3d-sphericalwedge.js';
import { resolveSphereSphere3D } from './board3d-spheresphere.js';
import { resolveSectionCylinder3D } from './board3d-sectioncylinder.js';
import { resolveSectionCone3D } from './board3d-sectioncone.js';
import { resolveSectionPyramid3D } from './board3d-sectionpyramid.js';
import { resolveSectionPrism3D } from './board3d-sectionprism.js';
import { resolveSectionCuboid3D } from './board3d-sectioncuboid.js';
import { resolveSectionOctahedron3D } from './board3d-sectionoctahedron.js';
import { resolveSectionTetrahedron3D } from './board3d-sectiontetrahedron.js';
import { resolveSectionIcosahedron3D } from './board3d-sectionicosahedron.js';
import { resolveSectionDodecahedron3D } from './board3d-sectiondodecahedron.js';
import { resolvePlatonicSection3D } from './board3d-platonic-section.js';
import { resolveGreatcircle3D } from './board3d-greatcircle.js';
import { resolveSphericalTriangle3D } from './board3d-sphericaltriangle.js';
import { resolvePlaneplane3D } from './board3d-planeplane.js';
import { resolveThreeview3D } from './board3d-threeview.js';
import { resolveBisectorPlane3D } from './board3d-bisectorplane.js';
import { resolveDeguaTetrahedron3D } from './board3d-deguatetrahedron.js';
import { resolveThreeperp3D } from './board3d-threeperp.js';
import { resolveTetrahedronVolume3D } from './board3d-tetrahedronvolume.js';
import { resolveTetrahedronOrtho3D } from './board3d-tetrahedronortho.js';
import { resolveCubeballs3D } from './board3d-cubeballs.js';
import { resolveMedialTetrahedron3D } from './board3d-medialtetrahedron.js';
import { resolveTetraballs3D } from './board3d-tetraballs.js';
import { resolveOctaballs3D } from './board3d-octaballs.js';
import { resolveExsphere3D } from './board3d-exsphere.js';
import { resolvePrismatoid3D } from './board3d-prismatoid.js';
import { resolveIcoballs3D } from './board3d-icoballs.js';
import { resolveDodecaballs3D } from './board3d-dodecaballs.js';
import { resolveDualpolyhedron3D } from './board3d-dualpolyhedron.js';
import { resolveSurfacePath3D } from './board3d-surfacepath.js';
import { resolveCylunfold3D } from './board3d-cylunfold.js';
import { resolveConeunfold3D } from './board3d-coneunfold.js';
import { resolveInscribedtetra3D } from './board3d-inscribedtetra.js';
import { resolveVarignon3D } from './board3d-varignon.js';
import { resolveFrustunfold3D } from './board3d-frustunfold.js';
import { resolveDisphenoid3D } from './board3d-disphenoid.js';
import { resolvePlatonicdihedral3D } from './board3d-platonicdihedral.js';
import { resolveApollonius3D } from './board3d-apollonius.js';
import { resolveZuheng3D } from './board3d-zunheng.js';
import { resolveZuhengzone3D } from './board3d-zuhengzone.js';
import { resolveZuhengwedge3D } from './board3d-zuhengwedge.js';
import { resolveZuhengsector3D } from './board3d-zuhengsector.js';
import { resolveArchimedes3D } from './board3d-archimedes.js';
import { resolveParaboloid3D } from './board3d-paraboloid.js';
import { resolvePappus3D } from './board3d-pappus.js';
import { resolveSteinmetz3D } from './board3d-steinmetz.js';
import { resolveTricylinder3D } from './board3d-tricylinder.js';
import { resolveSpherezone3D } from './board3d-spherezone.js';
import { resolveDandelin3D } from './board3d-dandelin.js';
import { resolveDandelinHyper3D } from './board3d-dandelinhyper.js';
import { resolveDandelinPara3D } from './board3d-dandelinpara3d.js';
import { resolveViviani3D } from './board3d-viviani3d.js';
import { resolveLoxodrome3D } from './board3d-loxodrome.js';
import { resolveConicDirectrix3D } from './board3d-conicdirectrix.js';
import { resolveTorusKnot3D } from './board3d-torusknot.js';
import { resolveHelicoid3D } from './board3d-helicoid.js';
import { resolveCatenoid3D } from './board3d-catenoid.js';
import { resolveMobius3D } from './board3d-mobius.js';
import { resolveHyperboloid3D } from './board3d-hyperboloid.js';
import { resolveSaddle3D } from './board3d-saddle.js';
import { resolveEnneper3D } from './board3d-enneper.js';
import { resolvePseudosphere3D } from './board3d-pseudosphere.js';
import { resolveTwohyperboloid3D } from './board3d-twohyperboloid.js';
import { resolveDini3D } from './board3d-dini.js';
import { resolveKleinBottle3D } from './board3d-klein.js';
import { resolveRomanSurface3D } from './board3d-roman.js';
import { resolveScherk3D } from './board3d-scherk.js';
import { resolveScherk2nd3D } from './board3d-scherk2nd.js';
import { resolveClelia3D } from './board3d-clelia.js';
import { resolveVillarceau3D } from './board3d-villarceau.js';
import { resolveTorusLink3D } from './board3d-toruslink.js';
import { resolveConjugateEnneper3D } from './board3d-conjenneper.js';
import { resolveBoySurface3D } from './board3d-boy.js';
import { resolveCrossCap3D } from './board3d-crosscap.js';
import { resolveTorusGeodesic3D } from './board3d-torusgeodesic.js';
import { resolveTorusGeodesicLink3D } from './board3d-torusgeodesiclink.js';
import { resolveWhitneyUmbrella3D } from './board3d-whitney.js';
import { resolveUnduloid3D } from './board3d-unduloid.js';
import { resolveNodoid3D } from './board3d-nodoid.js';
import { resolveBour3D } from './board3d-bour.js';
import { resolveDupinCyclide3D } from './board3d-dupincyclide.js';
import { resolveConoid3D } from './board3d-pluckerconoid.js';
import { resolveCayley3D } from './board3d-cayley.js';
import { resolveWallis3D } from './board3d-wallis.js';
import { resolveBohemian3D } from './board3d-bohemian.js';
import { resolveMonkeySaddle3D } from './board3d-monkey.js';
import { resolveTesseract3D } from './board3d-tesseract.js';
import { resolveSixteencell3D } from './board3d-sixteencell.js';
import { resolveTwentyfourcell3D } from './board3d-twentyfourcell.js';
import { resolveSixhundredcell3D } from './board3d-sixhundredcell.js';
import { resolveOnehundredtwentycell3D } from './board3d-onehundredtwentycell.js';
import { resolveClebschCubic3D } from './board3d-clebsch.js';
import { resolveHopfFibration3D } from './board3d-hopffibration.js';
import { resolvePentachoron3D } from './board3d-pentachoron.js';
import { resolveDarbouxCyclide3D } from './board3d-darboux.js';
import { resolveKusner3D } from './board3d-kusner.js';
import { resolveHenneberg3D } from './board3d-henneberg.js';
import { num, isId, color, opacity } from './board3d-common.js';

// 2026-11-15 D8 增量：transform3d 增加「ids 批量写法」（不是新 op）。
// 下方全部 BOARD3D_*_OPS 历史契约常量与既有 8 条命令分支逐字未动。

/** 每种图元允许的几何参数键（与 js/board3d.js 的 SHAPE_DEFS.params 对齐） */
export const BOARD3D_PARAM_KEYS = Object.freeze({
  box: ['w', 'h', 'd'],
  sphere: ['r'],
  cylinder: ['rt', 'rb', 'h'],
  cone: ['r', 'h'],
  pyramid: ['s', 'h'],
  prism: ['r', 'h'],
  tetra: ['s'],
  plane: ['w', 'h'],
  line: ['x1', 'y1', 'z1', 'x2', 'y2', 'z2'],
  point: ['s'],
  circle: ['r'],
  polygon: ['n', 'r'],
  label: [],
});

export const BOARD3D_TYPES = Object.freeze(Object.keys(BOARD3D_PARAM_KEYS));

export const BOARD3D_OPS = Object.freeze([
  'add3d', 'label3d', 'update3d', 'remove3d', 'clear3d', 'view3d', 'reset3d',
]);

/** measure 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_MEASURE_OPS = Object.freeze(['measure3d']);

/** 3D 分支完整命令集（既有 7 条 + 扩展），供文档 / 回归核对 */
export const BOARD3D_ALL_OPS = Object.freeze([...BOARD3D_OPS, ...BOARD3D_MEASURE_OPS]);

/** transform 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_TRANSFORM_OPS = Object.freeze(['transform3d']);
export const BOARD3D_FULL_OPS = Object.freeze([
  ...BOARD3D_ALL_OPS, ...BOARD3D_TRANSFORM_OPS,
]);

/** duplicate 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_DUPLICATE_OPS = Object.freeze(['duplicate3d']);

/** radial 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_RADIAL_OPS = Object.freeze(['radial3d']);

/** mirror 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_MIRROR_OPS = Object.freeze(['mirror3d']);

/** grid 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_GRID_OPS = Object.freeze(['grid3d']);

/** align 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_ALIGN_OPS = Object.freeze(['align3d']);

/** helix 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_HELIX_OPS = Object.freeze(['helix3d']);

/** bezier 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_BEZIER_OPS = Object.freeze(['bezier3d']);

/** arc 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_ARC_OPS = Object.freeze(['arc3d']);

/** polyhedron 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_POLYHEDRON_OPS = Object.freeze(['polyhedron3d']);

/** revolve 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_REVOLVE_OPS = Object.freeze(['revolve3d']);

/** torus 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_TORUS_OPS = Object.freeze(['torus3d']);

/** ellipsoid 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_ELLIPSOID_OPS = Object.freeze(['ellipsoid3d']);

/** capsule 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_CAPSULE_OPS = Object.freeze(['capsule3d']);

/** tube 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_TUBE_OPS = Object.freeze(['tube3d']);

/** prism 命令组（语义见对应 board3d-*.js 模块）。 */
export const BOARD3D_PRISM_OPS = Object.freeze(['prism3d']);

// 2026-11-22 D25：pyramid3d 通用棱锥 / 斜棱锥，给底面顶点 base + 顶点 apex（或 axis+height）
// 生成底面 + 侧棱线框（可选顶点球与顶点标注）。单独成组、不并入任何历史契约常量
// （BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / COMPLETE2 11 / COMPLETE3 12 /
// COMPLETE4 13 / COMPLETE5 14 / COMPLETE6 15 / COMPLETE7 16 / COMPLETE8 17 /
// COMPLETE9 18 / COMPLETE10 19 / COMPLETE11 20 / COMPLETE12 21 / COMPLETE13 22 /
// COMPLETE14 23 / COMPLETE15 24 条），按协作铁律逐字不变。
export const BOARD3D_PYRAMID_OPS = Object.freeze(['pyramid3d']);

// 2026-11-22 D26：frustum3d 通用棱台 / 斜棱台，给底面顶点 base + 相似比 ratio（或显式 top）
// 生成底面 + 顶面 + 侧棱线框（可选顶点球与 A/B/C… + A'/B'/C' 标注）。单独成组、不并入任何历史契约常量
// （BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / COMPLETE2 11 / COMPLETE3 12 /
// COMPLETE4 13 / COMPLETE5 14 / COMPLETE6 15 / COMPLETE7 16 / COMPLETE8 17 /
// COMPLETE9 18 / COMPLETE10 19 / COMPLETE11 20 / COMPLETE12 21 / COMPLETE13 22 /
// COMPLETE14 23 / COMPLETE15 24 / COMPLETE16 25 条），按协作铁律逐字不变。
export const BOARD3D_FRUSTUM_OPS = Object.freeze(['frustum3d']);

// 2026-11-23 D27：vector3d 空间向量 / 有向线段箭头，给起点 from + 终点 to 生成带圆锥箭头的
// 有向线段线框（可选端点小球与 A/B 标注）。单独成组、不并入任何历史契约常量
// （BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / COMPLETE2 11 / COMPLETE3 12 /
// COMPLETE4 13 / COMPLETE5 14 / COMPLETE6 15 / COMPLETE7 16 / COMPLETE8 17 /
// COMPLETE9 18 / COMPLETE10 19 / COMPLETE11 20 / COMPLETE12 21 / COMPLETE13 22 /
// COMPLETE14 23 / COMPLETE15 24 / COMPLETE16 25 / COMPLETE17 26 条），按协作铁律逐字不变。
export const BOARD3D_VECTOR_OPS = Object.freeze(['vector3d']);

// 2026-11-23 D28：cone3d 通用圆锥 / 斜圆锥，给底面圆心 base + 底面法向 axis + 半径 radius +
// 高 height（或显式 apex）生成圆底面 + 母线线框（可选顶点/底圈小球与 S/A/B/C 标注）。
// 单独成组、不并入任何历史契约常量
// （BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / COMPLETE2 11 / COMPLETE3 12 /
// COMPLETE4 13 / COMPLETE5 14 / COMPLETE6 15 / COMPLETE7 16 / COMPLETE8 17 /
// COMPLETE9 18 / COMPLETE10 19 / COMPLETE11 20 / COMPLETE12 21 / COMPLETE13 22 /
// COMPLETE14 23 / COMPLETE15 24 / COMPLETE16 25 / COMPLETE17 26 / COMPLETE18 27 条），
// 按协作铁律逐字不变。
export const BOARD3D_CONE_OPS = Object.freeze(['cone3d']);

// 2026-11-23 D29：cylinder3d 通用圆柱 / 斜圆柱，给底面圆心 base + 底面法向 axis + 半径 radius +
// 高 height（或显式顶面圆心 top）生成底圈 + 顶圈 + 侧母线线框（可选圆心/圈点小球与 O/A…/A'… 标注）。
// 单独成组、不并入任何历史契约常量
// （BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / COMPLETE2 11 / COMPLETE3 12 /
// COMPLETE4 13 / COMPLETE5 14 / COMPLETE6 15 / COMPLETE7 16 / COMPLETE8 17 /
// COMPLETE9 18 / COMPLETE10 19 / COMPLETE11 20 / COMPLETE12 21 / COMPLETE13 22 /
// COMPLETE14 23 / COMPLETE15 24 / COMPLETE16 25 / COMPLETE17 26 / COMPLETE18 27 /
// COMPLETE19 28 条），按协作铁律逐字不变。
export const BOARD3D_CYLINDER_OPS = Object.freeze(['cylinder3d']);

// 2026-11-23 D30：plane3d 任意空间平面面片，给中心 center + 法向 axis（或三点 points 定面）+
// 宽 width + 高 height 生成边界 + 可选网格 + 法向量 + 角点小球与 A/B/C/D·O 标注。
// 单独成组、不并入任何历史契约常量
// （BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / COMPLETE2 11 / … / COMPLETE20 29 条），
// 按协作铁律逐字不变。
export const BOARD3D_PLANE_OPS = Object.freeze(['plane3d']);

// 2026-11-24 D31：conefrustum3d 通用圆台 / 斜圆台，给下底圆心 base + 法向 axis + 下底半径
// radiusBottom + 上底半径 radiusTop + 高 height（或显式 top）生成下底圈 + 上底圈 + 侧母线线框
// （可选圆心/圈点小球与 O/A…/A'… 标注）。正圆台各侧母线等长、锥顶落在 axis 轴上；斜圆台
// 侧母线变长、锥顶偏离轴线；radiusTop=0 退化圆锥、=radiusBottom 退化圆柱。
// 单独成组、不并入任何历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 /
// COMPLETE2 11 / … / COMPLETE21 30 条），按协作铁律逐字不变。
export const BOARD3D_CONEFRUSTUM_OPS = Object.freeze(['conefrustum3d']);

// 2026-11-24 D32：dihedral3d 空间二面角 / 平面角标注，给棱上两点 edge + 两个半平面内点
// pointA / pointB 生成棱线 + 垂足 + 两条垂直棱的射线 + 圆弧 + 角度读数（可选小球与连线）。
// 单独成组、不并入任何历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 /
// COMPLETE2 11 / … / COMPLETE22 31 条），按协作铁律逐字不变。
export const BOARD3D_DIHEDRAL_OPS = Object.freeze(['dihedral3d']);

// 2026-11-24 D33：lineplane3d 直线与平面所成角，给直线两点 line + 平面三点 points
// （或 center+axis）生成直线 + 平面面片 + 斜足 V + 垂足 H + 斜线/垂线/射影 + 圆弧 + 角度读数。
// 单独成组、不并入任何历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 /
// COMPLETE2 11 / … / COMPLETE23 32 条），按协作铁律逐字不变。
export const BOARD3D_LINEPLANE_OPS = Object.freeze(['lineplane3d']);

// 2026-11-24 D34：pointplane3d 点到平面的距离，给 point + 平面三点 points
// （或 center+axis）生成平面面片 + 垂线段 PH + 直角符号 + 可选法向量杆 + 小球 + 距离读数。
// 单独成组、不并入任何历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 /
// COMPLETE2 11 / … / COMPLETE23 32 / COMPLETE24 33 条），按协作铁律逐字不变。
export const BOARD3D_POINT_PLANE_OPS = Object.freeze(['pointplane3d']);

// 2026-11-25 D35：skewline3d 两条空间直线的公垂线与距离，给 from1/to1/from2/to2
// 生成两条直线 + 公垂线段 MN + M/N 处直角符号 + 可选小球 + 距离读数。
// 单独成组、不并入任何历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 /
// COMPLETE2 11 / … / COMPLETE24 33 / COMPLETE25 34 条），按协作铁律逐字不变。
export const BOARD3D_SKEWLINE_OPS = Object.freeze(['skewline3d']);

// 2026-11-25 D36：lineangle3d 两空间直线夹角，给 from1/to1/from2/to2 生成
// 两条直线 + 过 O 平行于 L2 的辅助线 + 两条射线 + 圆弧 + 角度读数。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 /
// COMPLETE2 11 / … / COMPLETE25 34 / COMPLETE26 35 条），历史常量逐字不变。
export const BOARD3D_LINE_ANGLE_OPS = Object.freeze(['lineangle3d']);

// 2026-11-25 D37：pointline3d 点到空间直线的距离，给 point + from/to 生成
// 空间直线 + 垂线段 PH + H 处直角符号 + 可选小球 + 距离读数。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 /
// COMPLETE2 11 / … / COMPLETE26 35 / COMPLETE27 36 条），历史常量逐字不变。
export const BOARD3D_POINT_LINE_OPS = Object.freeze(['pointline3d']);

// 2026-11-25 D38：relation3d 空间平行 / 垂直关系标注，给 line1/line2 或 line+平面
// 生成 ∥ 记号 / ⊥ 直角符号 + 关系文字。同样单独成组、不并入历史契约常量
// （BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / … / COMPLETE27 36 / COMPLETE28 37 条），
// 历史常量逐字不变。
export const BOARD3D_RELATION_OPS = Object.freeze(['relation3d']);

// 2026-11-26 D39：circumsphere3d 四点外接球，给四个不共面点反求球心与半径，
// 生成三个正交大圆 + 球心到四顶点半径线段 + 球心/顶点/半径标注。同样单独成组、
// 不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / … /
// COMPLETE28 37 / COMPLETE29 38 条），历史常量逐字不变。
export const BOARD3D_CIRCUMSPHERE_OPS = Object.freeze(['circumsphere3d']);

// 2026-11-26 D40：insphere3d 四面体内切球，给四个不共面点反求内心与内切球半径，
// 生成三个正交大圆 + 四面体六棱 + 内心到四个切点半径线段 + 内心/顶点/切点/半径标注。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / COMPLETE 10 / … /
// COMPLETE29 38 / COMPLETE30 39 条），历史常量逐字不变。
export const BOARD3D_INSPHERE_OPS = Object.freeze(['insphere3d']);

// 2026-11-26 D41：euler3d 四面体外接球 / 内切球与欧拉不等式（R≥3r、Grace–Danielsson）。
// 组合复用 D39/D40 的纯几何求解，生成六棱 + 两球各三大圆 + 球心连线 + 不等式标注。
// 同样单独成组、不并入历史契约常量，历史常量逐字不变。
export const BOARD3D_EULER_OPS = Object.freeze(['euler3d']);

// 2026-11-26 D42：centroid3d 四面体重心与四条中线（重心分中线 3:1、四等分体积）。
// 同样单独成组、不并入历史契约常量，历史常量逐字不变。
export const BOARD3D_CENTROID_OPS = Object.freeze(['centroid3d']);

// 2026-11-27 D43：solidmetrics3d 正多面体内外接球 / 棱长 / 欧拉公式验证。
// 复用 D17 polyhedron3d 的顶点与棱定义，单独成组、不并入历史契约常量。
export const BOARD3D_SOLIDMETRICS_OPS = Object.freeze(['solidmetrics3d']);

// 2026-11-27 D44：sectionsphere3d 平面截球截面圆（球 + 截面圆 + OO' 垂线 + r²+d²=R² 验证）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / … / COMPLETE34 43 条），
// 历史常量逐字不变。
export const BOARD3D_SECTIONSPHERE_OPS = Object.freeze(['sectionsphere3d']);

// 2026-11-27 D45：circumcircle3d 空间不共线三点定圆（圆心/半径线性解 + 三边 + 圆 + 半径 + 法向）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / … / COMPLETE35 44 条），
// 历史常量逐字不变。
export const BOARD3D_CIRCUMCIRCLE_OPS = Object.freeze(['circumcircle3d']);

// 2026-11-27 D46：sphericalcap3d 球冠 / 球缺 / 球台（单平面 cap 或双平面 zone，
// 底圆 + 圆盘辐条 + 经线曲母线 + 轴线 + R/d/h/a/V/S 标注，a²=h(2R−h)、S=2πRh、
// V=πh(3a1²+3a2²+h²)/6，cap 的 a2=0 与 V=πh²(3R−h)/3 二阶交叉校验）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / … /
// COMPLETE35 44 / COMPLETE36 45 条），历史常量逐字不变。
export const BOARD3D_SPHERICALCAP_OPS = Object.freeze(['sphericalcap3d']);

// 2026-11-27 D47：spheresector3d 球扇形 / 球锥（球心为锥顶 + 球冠曲面为顶，
// 底圆 + 圆盘辐条 + 球心直母线 + 球冠曲母线 + 轴线 + R/d/h/a/S/V 标注，
// V=2πR²h/3=V_cap+V_cone=R·S_cap/3、S=2πRh+πaR、a²=h(2R−h)）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / … /
// COMPLETE36 45 / COMPLETE37 46 条），历史常量逐字不变。
export const BOARD3D_SPHERESECTOR_OPS = Object.freeze(['spheresector3d']);

// 2026-11-28 D48：sphericalwedge3d 球楔 / 球瓣（两过球心大圆平面夹角切出的那一瓣，
// 公共棱直径 + 两个半大圆侧面 + 球面曲楔面 + R/α/V/S 标注，
// V=2αR³/3、S曲=2αR²、S侧=πR²、S=S曲+πR²、V=R·S曲/3）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / … /
// COMPLETE37 46 / COMPLETE38 47 条），历史常量逐字不变。
export const BOARD3D_SPHERICALWEDGE_OPS = Object.freeze(['sphericalwedge3d']);

// 2026-11-28 D49：spheresphere3d 两球相交公共圆（两球心距 d + 交平面有向距离 x
// + 交圆半径 a + r1/r2/d/x/a 标注，a²=r1²−x²=r2²−(d−x)²、交圆点恒在两球面且恒在交平面）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / … /
// COMPLETE38 47 / COMPLETE39 48 条），历史常量逐字不变。
export const BOARD3D_SPHERESPHERE_OPS = Object.freeze(['spheresphere3d']);

// 2026-11-28 D50：sectioncylinder3d 平面截圆柱截面椭圆（截面与柱轴夹角 θ +
// 长半轴 a=radius/sinθ + 短半轴 b=radius + S=πab，椭圆点恒在柱面且在截面内）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / ALL 8 / FULL 9 / … /
// COMPLETE39 48 / COMPLETE40 49 条），历史常量逐字不变。
export const BOARD3D_SECTIONCYLINDER_OPS = Object.freeze(['sectioncylinder3d']);

// 2026-11-29 D51：sectioncone3d 平面截圆锥截面椭圆（圆锥面与截面联立的纯解析椭圆解，
// a=distance·sinθ·sinα·cosα/(cos²α−cos²θ)、b=distance·sinθ·sinα/√(cos²α−cos²θ)、S=πab，
// 椭圆点恒在锥面且在截面内；θ≤α 抛物线/双曲线原子拒绝）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / … / COMPLETE40 49 / COMPLETE41 50 条），
// 历史常量逐字不变。
export const BOARD3D_SECTIONCONE_OPS = Object.freeze(['sectioncone3d']);

// 2026-11-29 D52：sectionpyramid3d 棱锥平行截面（相似比 k → 面积比 k²、体积比 k³，
// 截面点 = apex+k(P−apex)，V小=k³V、V台=(1−k³)V，Newell 面积向量求底面/截面面积）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / … / COMPLETE41 50 / COMPLETE42 51 条），
// 历史常量逐字不变。
export const BOARD3D_SECTIONPYRAMID_OPS = Object.freeze(['sectionpyramid3d']);

// 2026-11-29 D53：sectionprism3d 棱柱平行截面（比例 k → 截面与底面全等 S截=S底、
// 体积按高线性分割 V下=kV、V上=(1−k)V，截面点 = Pi+k·vector，祖暅原理）。
// 同样单独成组、不并入历史契约常量（BOARD3D_OPS 7 / … / COMPLETE42 51 / COMPLETE43 52 条），
// 历史常量逐字不变。
export const BOARD3D_SECTIONPRISM_OPS = Object.freeze(['sectionprism3d']);

// 2026-11-29 D54：sectioncuboid3d 平面截正方体 / 长方体截面（平面与 12 条棱求交、
// 排序成 3~6 边凸多边形，S=Newell 面积、L=周长，恒在截平面且恒在棱上）。
// 单独成组、不并入历史契约常量（BOARD3D_OPS 7 / … / COMPLETE43 52 / COMPLETE44 53 条），
// 历史常量逐字不变。
export const BOARD3D_SECTIONCUBOID_OPS = Object.freeze(['sectioncuboid3d']);
export const BOARD3D_SECTIONOCTAHEDRON_OPS = Object.freeze(['sectionoctahedron3d']);
export const BOARD3D_SECTIONTETRAHEDRON_OPS = Object.freeze(['sectiontetrahedron3d']);
// 2026-12-09 D57：sectionicosahedron3d 平面截正二十面体截面（平面与 30 棱求交、
// 排序成 3~12 边凸多边形，S=Newell 面积、L=周长，恒在截平面且恒在棱上）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_SECTIONICOSAHEDRON_OPS = Object.freeze(['sectionicosahedron3d']);
// 2026-12-10 D58：sectiondodecahedron3d 平面截正十二面体截面（20 顶点 30 棱求交、
// 排序成 3~10 边凸多边形，S=Newell 面积与 shoelace 双算一致、L=周长，
// 恒在截平面且恒在棱上；棱长 a=2·radius/(φ√3)、体积 V=(15+7√5)·a³/4）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_SECTIONDODECAHEDRON_OPS = Object.freeze(['sectiondodecahedron3d']);
// 2026-12-10 D59：sectionplatonic3d 五种柏拉图立体截面对照表（同一截平面下
// 并排画正四面体/正方体/正八面体/正十二面体/正二十面体的截口，复用五个既有
// sectionXXXGeometry 纯函数，标 n/S/S-R²/L/a/V 与 V−E+F=2）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_SECTIONPLATONIC_OPS = Object.freeze(['sectionplatonic3d']);
// 2026-12-10 D60：greatcircle3d 球面两点大圆与球面最短距离（球心角 θ、d=Rθ、
// 弦长=2R·sin(θ/2)，球面 slerp 劣弧恒在球面与大圆平面，A/B 对径或重合退化处理）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_GREATCIRCLE_OPS = Object.freeze(['greatcircle3d']);
// 2026-12-10 D61：sphericaltriangle3d 球面三角形与球面盈余（Girard 定理面积 S=R²E、
// L'Huilier 公式面积双算），三条大圆劣弧围成封闭球面三角形，内角和 > 180°。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_SPHERICALTRIANGLE_OPS = Object.freeze(['sphericaltriangle3d']);
// 2026-12-11 D62：planeplane3d 两平面交线与夹角（交线方向 w=n₁×n₂、交点
// P₀=α·n₁+β·n₂ 解 2×2 线性系统、锐角夹角 θ=arccos(|n₁·n₂|)，两平面面片 +
// 交线 + 两法向 + 夹角圆弧 + P₀/θ 读数；平行或重合原子拒绝）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_PLANEPLANE_OPS = Object.freeze(['planeplane3d']);
// 2026-12-11 D63：threeview3d 空间几何体三视图正交投影（主视图 front=xz / 俯视图
// top=xy / 左视图 left=yz，长对正 front.x=top.x、高平齐 front.z=left.z、宽相等
// top.y=left.y；viewGap 平移三视图分开，原立体线框 + 三投影 + 投射线 + 视图名标注）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_THREEVIEW_OPS = Object.freeze(['threeview3d']);
// 2026-12-11 D64：bisectorplane3d 二面角平分面（两相交平面的角平分面 m₁∝n₁−n₂、
// m₂∝n₁+n₂，两平分面法向点积恒 0 垂直、与两原平面成等角、共过原交线，等距采样校验；
// 平行或重合原子拒绝）。单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_BISECTORPLANE_OPS = Object.freeze(['bisectorplane3d']);
// 2026-12-11 D65：deguatetrahedron3d 三直角四面体（de Gua 定理 / 空间勾股：
// S斜²=S₁²+S₂²+S₃²，V=abc/6，外接球 R=½√(a²+b²+c²)，O 到斜面的高 h=3V/S；
// 正交基 / 面积恒等式 / 高 / 外接球 / 垂足共面逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_DEGUATETRAHEDRON_OPS = Object.freeze(['deguatetrahedron3d']);
// 2026-12-12 D66：threeperp3d 三垂线定理（平面内直线 d·n=0 时 d·(A−P)=d·(A−O) 恒等，
// 统一正定理「射影⊥⇒斜线⊥」与逆定理「斜线⊥⇒射影⊥」；3-4-5 经典构型；
// 恒等式 / 平面内 / 勾股 / 前提垂直逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_THREEPERP_OPS = Object.freeze(['threeperp3d']);
// 2026-12-12 D67：tetrahedronvolume3d 任意四面体体积（标量三重积/混合积：
// V=|det[u;v;w]|/6、平行六面体 6V、det 展开式双算、置换变号、四面 Sᵢhᵢ=3V、
// 平移/缩放 k³/置换不变逐项原子校验）。单独成组、不并入任何历史契约常量。
export const BOARD3D_TETRAHEDRONVOLUME_OPS = Object.freeze(['tetrahedronvolume3d']);
// 2026-12-12 D68：tetrahedronortho3d 正四面体对棱垂直与对棱中点连线（三组对棱点积=0、
// 中点连线是异面直线公垂线段 |w|=a/√2、三连线互相垂直且共重心、六棱等长逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_TETRAHEDRONORTHO_OPS = Object.freeze(['tetrahedronortho3d']);
// 2026-12-13 D69：cubeballs3d 正方体三球切接（外接球 R=√3a/2、棱切球 ρ=√2a/2、
// 内切球 r=a/2、R:ρ:r=√3:√2:1、R²=ρ²+r²，顶点/棱中点/面心到球心距离与切点垂直
// 逐项原子校验）。单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_CUBEBALLS_OPS = Object.freeze(['cubeballs3d']);
// 2026-12-13 D70：medialtetrahedron3d 四面体中点截面（中点八面体体积四分割，
// 四角四面体各 V/8、中点八面体 V/2、V=4·V/8+V/2、中点棱减半逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_MEDIALTETRAHEDRON_OPS = Object.freeze(['medialtetrahedron3d']);
// 2026-12-13 D71：tetraballs3d 正四面体三球切接（外接球 R=√6a/4、棱切球 ρ=√2a/4、
// 内切球 r=R/3=√6a/12、R:ρ:r=3:√3:1、R=3r、ρ²=R·r，六棱等长/顶点棱中点面心
// 到球心距离/切点垂直棱面/高与体积守恒逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_TETRABALLS_OPS = Object.freeze(['tetraballs3d']);
// 2026-12-13 D72：octaballs3d 正八面体三球切接（外接球 R=√2a/2、棱切球 ρ=a/2、
// 内切球 r=√6a/6、R:ρ:r=√6:√3:√2、R²:ρ²:r²=6:3:2、1/R²:1/ρ²:1/r²=1:2:3、
// 1/r²=1/R²+1/ρ²，十二棱等长/顶点棱中点面心到球心距离/切点垂直棱面/
// 对面心反向/体对角线/表面积体积守恒逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_OCTABALLS_OPS = Object.freeze(['octaballs3d']);
// 2026-12-14 D73：exsphere3d 四面体内切球/旁切球与内心/旁心（内心 I=ΣSᵢPᵢ/S、r=3V/S，
// 旁心 Iᵢ=(−SᵢPᵢ+Σ_{j≠i}SⱼPⱼ)/(S−2Sᵢ)、rᵢ=3V/(S−2Sᵢ)，正四面体 rᵢ=2r；
// 四面距离、体积分解 V=S·r/3=(S−2Sᵢ)·rᵢ/3、重心重建、内外侧定向逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_EXSPHERE_OPS = Object.freeze(['exsphere3d']);
// 2026-12-14 D74：prismatoid3d 拟柱体体积公式 / 辛普森公式
// （V=h/6·(S₀+4Sₘ+S₁) 统一棱柱 V=S₀h、棱锥 V=S₀h/3、棱台 V=h/3(S₀+√S₀S₁+S₁)；
// 上下底平行、分块 Simpson 求和、经典公式一致、ratio 面积相似比逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_PRISMATOID_OPS = Object.freeze(['prismatoid3d']);
// 2026-12-14 D75：icoballs3d 正二十面体三球切接
// （R=√(10+2√5)a/4、ρ=(1+√5)a/4、r=√3(3+√5)a/12；
// R²+3r²=4ρ² 即 R²−ρ²=3(ρ²−r²)；12 顶点/30 棱/20 面、每顶点 5 棱 5 面逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_ICOBALLS_OPS = Object.freeze(['icoballs3d']);
// 2026-12-14 D76：dodecaballs3d 正十二面体三球切接
// （R=√3(1+√5)a/4、ρ=(3+√5)a/4、r=√(250+110√5)a/20；
// R²+15r²=12ρ² 即 R²−ρ²=a²/4；20 顶点/30 棱/12 面、欧拉 2、V=S·r/3 逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_DODECABALLS_OPS = Object.freeze(['dodecaballs3d']);
// 2026-12-15 D77：dualpolyhedron3d 柏拉图立体对偶嵌套
// （对偶顶点=原面心、对偶棱⊥原棱、对偶面心=原顶点方向、对偶面心距=radius·r/R；
// 拓扑 V↔F 互换、E 不变、欧拉 2，五种柏拉图立体逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_DUALPOLYHEDRON_OPS = Object.freeze(['dualpolyhedron3d']);
// 2026-12-15 D78：surfacepath3d 长方体表面最短路径 / 蚂蚁爬行 / 展开图
// （三展开 √((p+q)²+s²) 取最小，折点 F 满足 |A−F|+|F−B|=展开直线长；
// 勾股、折点在公共棱、最短=min、表面路≥体对角线逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_SURFACEPATH_OPS = Object.freeze(['surfacepath3d']);
// 2026-12-15 D79：cylunfold3d 圆柱侧面展开 / 蚂蚁绕柱最短路径（测地线）
// （展开宽 2πr，L=√((rΔθ)²+Δh²) 按缠绕 k 取最小；展开直线=柱面螺旋弧长等距不变量、
// 勾股、端点在柱面、侧面路≥穿内部弦长逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_CYLUNFOLD_OPS = Object.freeze(['cylunfold3d']);
// 2026-12-15 D80：coneunfold3d 圆锥侧面展开 / 蚂蚁绕锥最短路径（测地线）
// （扇形张角 Φ=2πr/L，L=√(r²+h²)，L_k=√(s_A²+s_B²−2·s_A·s_B·cos(φ_B+kΦ−φ_A)) 按缠绕 k 取最小；
// 展开直线=锥面测地线三维弧长、母线勾股、扇形弧长=底面周长、余弦定理、端点在锥面、
// 侧面路≥穿内部弦长逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_CONEUNFOLD_OPS = Object.freeze(['coneunfold3d']);
// 2026-12-16 D81：inscribedtetra3d 正方体内接正四面体（相间顶点 / 星状八面体）
// （棱长 s=a√2、外接球 R=√3a/2、内切球 r=R/3、体积 V=a³/3、4 角四面体各 a³/6，
// 混合积体积、六棱等长、面对角线、顶点等距、重心=中心、V+4·角=a³、欧拉 2 逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_INSCRIBEDTETRA_OPS = Object.freeze(['inscribedtetra3d']);
// 2026-12-16 D82：varignon3d 空间四边形瓦里尼翁平行四边形（四边中点共面成平行四边形）
// （EF=AC/2、FG=BD/2、对边平行等长、两中点对角线互相平分于重心、周长=|AC|+|BD|、
// 面积=|AC×BD|/4=½·空间四边形向量面积、四中点共面、四点严格不共面逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_VARIGNON_OPS = Object.freeze(['varignon3d']);
// 2026-12-16 D83：frustunfold3d 圆台侧面展开最短路径（蚂蚁绕台 / 环扇形展开 / 台面测地线）
// （补成整圆锥 ratio=(R−r)/L、母线 L=√((R−r)²+h²)、环扇形 ρ_top=r/ratio ρ_bottom=R/ratio
//  张角 Φ=2π(R−r)/L、每绕行余弦定理 + |Δφ|≤π + 展开直线不得穿进上底孔 minρ≥ρ_top、
//  展开直线=台面测地线三维弧长等距不变量、侧面路≥穿内部弦长逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_FRUSTUNFOLD_OPS = Object.freeze(['frustunfold3d']);
// 2026-12-16 D84：disphenoid3d 等腰四面体 / 等面四面体
// （顶点 (x,y,z)(x,−y,−z)(−x,y,−z)(−x,−y,z)，三组对棱相等、四 face 全等、
//  外接球心=重心=center R=√(x²+y²+z²)、体积 V=8xyz/3、内切球 r=3V/S、
//  单面面积 2√(x²y²+x²z²+y²z²)、欧拉 2、R≥3r 逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_DISPHENOID_OPS = Object.freeze(['disphenoid3d']);
// 2026-12-17 D85：platonicdihedral3d 正多面体二面角对照表
// （tetra/cube/octa/dodeca/icosa 五种柏拉图立体，欧拉 V−E+F=2、顶点共外接球、棱等长、
//  逐棱内二面角 cosθ=−(n₁·n₂) 相等且=理论 1/3,0,−1/3,−√5/5,−√5/3 逐项原子校验）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_PLATONICDIHEDRAL_OPS = Object.freeze(['platonicdihedral3d']);
// 2026-12-17 D86：apollonius3d 空间阿波罗尼斯球（到两定点距离成定比的轨迹球）
// （球心 C=(A−k²B)/(1−k²)、半径 r=k|AB|/|1−k²|、内外分点定比=k、球心分比=k²、
//  赤道大圆采样点轨迹恒等式逐点成立，脏输入与 k≈1 退化原子拒绝）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_APOLLONIUS_OPS = Object.freeze(['apollonius3d']);
// 2026-12-18 D87：zunheng3d 祖暅原理球体积推导
// （半球截面积 π(R²−z²)=外切圆柱挖倒立圆锥环形截面 πR²−πz² 逐层恒等、
//  勾股 r²+z²=R²、圆锥截面半径线性、V柱−V锥=⅔πR³=数值积分、V球=⁴⁄₃πR³
//  逐项原子校验，脏输入原子拒绝）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_ZUHENG_OPS = Object.freeze(['zunheng3d']);
// 2026-12-18 D88：zuhengzone3d 祖暅原理球缺/球台体积推导
// （球带截面积 π(R²−z²)=圆柱挖圆锥台环形截面 πR²−πz² 逐层恒等、球截面勾股、
//  圆锥台半径线性、V柱−V锥台=V解析=Simpson 积分=球缺体积差
//  逐项原子校验，脏输入原子拒绝）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_ZUHENGZONE_OPS = Object.freeze(['zuhengzone3d']);
// 2026-12-18 D89：zuhengwedge3d 祖暅原理球楔体积推导
// （球楔扇形截面积 θ(R²−w²)/2=扇形柱 θR²/2−双圆锥扇形 θw²/2 逐层恒等、
//  勾股、圆锥半径线性、V扇形柱−V双圆锥扇形=V解析=Simpson 积分=占比×球体积
//  逐项原子校验，脏输入原子拒绝）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_ZUHENGWEDGE_OPS = Object.freeze(['zuhengwedge3d']);
// 2026-12-19 D90：zuhengsector3d 祖暅原理球扇形体积推导
// （锥段 πρ²=πr₁²(w/z₁)² 与球冠段 π(R²−w²)=πR²−πw² 逐层恒等、勾股 r₁²+z₁²=R²、
//  V扇形=V锥+V冠=V锥+(V柱段−V锥台段)=⅔πR²h=S冠·R/3=Simpson 积分
//  逐项原子校验，脏输入原子拒绝）。
// 单独成组、不并入任何历史契约常量，历史常量逐字不变。
export const BOARD3D_ZUHENGSECTOR_OPS = Object.freeze(['zuhengsector3d']);
// 2026-12-19 D91：archimedes3d 阿基米德球体积定理（墓碑定理 2:3:1）
// （球截面 π(R²−w²)+双圆锥截面 πw²=圆柱截面 πR² 逐层恒等、勾股、锥半径线性、
//  V球+V双锥=V柱=2πR³、V球:V柱:V锥=2:3:1、Simpson 积分四路互校，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_ARCHIMEDES_OPS = Object.freeze(['archimedes3d']);
// 2026-12-19 D92：paraboloid3d 阿基米德旋转抛物体体积定理
// （抛物线母线 r²=R²·t/h、正置抛物体截面积 πR²t/h + 倒置抛物体截面积 πR²(h−t)/h
//  =圆柱截面积 πR² 逐层恒等、V抛=½πR²h=(3/2)·内接锥、V抛+V逆=V柱、Simpson 积分
//  四路互校，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_PARABOLOID_OPS = Object.freeze(['paraboloid3d']);
// 2026-12-19 D93：pappus3d 帕普斯质心旋转体体积定理
// （生成圆面积 A=πr²、圆周长 s=2πr、形心路程 Lc=2πR，第一定理 V=A·Lc=2π²Rr²、
//  第二定理 S=s·Lc=4π²Rr、V/S=r/2、体积与表面积 Simpson 积分四路互校，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_PAPPUS_OPS = Object.freeze(['pappus3d']);
// 2026-12-20 D94：steinmetz3d 牟合方盖（两正交圆柱公共体，祖暅求球体积经典对照体）
// （勾股 a²+w²=r²、逐层 S方=4(r²−w²)、S球=π(r²−w²)、S方/S球=4/π 恒定、
//  V盖=16r³/3、V球=(π/4)V盖=4πr³/3、V盖/V立=2/3、Simpson 积分四路互校，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_STEINMETZ_OPS = Object.freeze(['steinmetz3d']);
// 2026-12-20 D95：tricylinder3d 三圆柱公共体（牟合方盖推广，三条两两正交圆柱公共体）
// （分段截面积 A(w)=4(r²−w²)（|w|≥r/√2）或 4|w|a+πr²−4r²arcsin(|w|/r)（切角）、
//  极心 A(0)=πr²、|w|=r/√2 两段连续同为 2r²、V=8(2−√2)r³、
//  V=(3/2)(2−√2)·V牟=(2−√2)·8r³、Simpson 积分与 shoelace 截面积互校，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_TRICYLINDER_OPS = Object.freeze(['tricylinder3d']);
// 2026-12-21 D96：spherezone3d 球带面积定理（阿基米德 zone theorem，球带侧面积=外接圆柱侧面积）
//  （S=2πRh 只与带高有关、面积元 2πρ·R/ρ 恒为 2πR、Simpson 积分、全球 S=4πR²、S/S柱=1，
//  换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_SPHEREZONE_OPS = Object.freeze(['spherezone3d']);
// 2026-12-21 D97：dandelin3d 丹德林双球定理（圆锥截椭圆的焦点来源）
//  （两内切球与截平面切点=焦点 F₁/F₂、PF₁+PF₂=2a 恒定、e=c/a=cosβ/cosα、
//  b²=a²−c²、切线长 |PTᵢ|=|PFᵢ|、焦点在平面/切圆在锥面、换轴/平移不变，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_DANDELIN_OPS = Object.freeze(['dandelin3d']);
// 2026-12-21 D98：dandelinhyper3d 丹德林双球定理·双曲线分支（圆锥截双曲线的焦点来源）
//  （|PF₁−PF₂|=2a 恒定、切线长 |PTᵢ|=|PFᵢ|、e=c/a=cosβ/cosα>1、c²=a²+b²、
//  焦点在平面/切圆在锥面、换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_DANDELINHYPER_OPS = Object.freeze(['dandelinhyper3d']);
// 2026-12-21 D99：dandelinpara3d 丹德林单球定理·抛物线（圆锥截抛物线的焦点来源）
//  （|PF|=dist(P,准线) 焦点—准线等距、切线长 |PF|=√(|PC|²−ρ²)、e=1、顶点焦点距=p、
//  焦点在平面/准线在平面/切圆在锥面、换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_DANDELINPARA_OPS = Object.freeze(['dandelinpara3d']);
// 2026-12-22 D100：viviani3d 维维亚尼曲线（球与偏心圆柱交线 / Viviani's window）
//  （逐采样点双重归属球面与圆柱面、xy 投影圆、xz 投影抛物线 w²=R(R−a)、
//  上下叶对称、内切点 T=(R,0,0)、球面窗口面积 S=2R²(π−2) Simpson 积分原子校验、
//  换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_VIVIANI_OPS = Object.freeze(['viviani3d']);
// 2026-12-22 D101：loxodrome3d 球面斜航线（恒向线 / 等角航线 / rhumb line）
//  （与每条经线恒角 α、墨卡托投影直线、弧长 R|Δφ|/cosα、大圆最短路下界 L≥L_gc、
//  换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_LOXODROME_OPS = Object.freeze(['loxodrome3d']);
// 2026-12-22 D102：conicdirectrix3d 圆锥曲线第二定义（焦点—准线—离心率 e=PF/d）
//  （统一极坐标 r=ed/(1−e cosθ)、e<1 椭圆 a²=b²+c²、e=1 抛物线 f=d/2、
//  e>1 双曲线 c²=a²+b²、换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_CONICDIRECTRIX_OPS = Object.freeze(['conicdirectrix3d']);
// 2026-12-22 D103：torusknot3d 环面纽结 T(p,q)（环面归属、T·n=0、
//  弧长 Simpson 积分与 2048 段折线核对、闭合与 gcd(p,q)=1 互质、换轴/平移不变，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_TORUSKNOT_OPS = Object.freeze(['torusknot3d']);
// 2026-12-23 D104：helicoid3d 正螺旋面（极小曲面 H=0、K=−c²/(u²+c²)²、直纹面、
//  正交参数网与中心差分曲率/螺距/面积 256 步 Simpson 校验、换轴/平移不变，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_HELICOID_OPS = Object.freeze(['helicoid3d']);
// 2026-12-23 D105：catenoid3d 悬链面（旋转极小曲面 H=0、K=−1/(a²cosh⁴(s/a))、
//  与正螺旋面局部等距、正交参数网与中心差分曲率/旋转面归属/面积 256 步 Simpson 校验、
//  换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_CATENOID_OPS = Object.freeze(['catenoid3d']);
// 2026-12-23 D106：mobius3d 莫比乌斯带（单侧曲面 N(u+2π,−v)=−N(u,v)、单条闭合边界、
//  直母线、正交网与中心差分曲率/单侧性/面积/边界长原子校验、换轴/平移不变，
//  脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_MOBIUS_OPS = Object.freeze(['mobius3d']);
// 2026-12-23 D107：hyperboloid3d 单叶双曲面（双族直母线/双直纹面、隐式/正交网/
// 中心差分曲率/面积/渐近锥原子校验、换轴/平移不变，脏输入原子拒绝）。
// 单独成组、不并入任何历史契约常量。
export const BOARD3D_HYPERBOLOID_OPS = Object.freeze(['hyperboloid3d']);
// 2026-12-24 D108：hyperbolicparaboloid3d 双曲抛物面/马鞍面（双族直母线另一类/
// 渐近网/隐式方程/中心差分曲率/鞍点主曲率/面积原子校验、换轴/平移不变，
// 脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_SADDLE_OPS = Object.freeze(['hyperbolicparaboloid3d']);
// 2026-12-24 D109：enneper3d 恩内佩尔极小曲面（Weierstrass f=1,g=w/等温极小面/
// 中心差分 H≡0 与 K=−4/Q⁴/Weingarten 高斯映射共形/渐近方向/面积与总曲率
// 闭式原子校验、换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_ENNEPER_OPS = Object.freeze(['enneper3d']);
// 2026-12-24 D110：pseudosphere3d 伪球面（曳物线旋转面/常负高斯曲率 K=−1/a²/
// 曳物线切线长恒 a/非极小 H/面积与总曲率与经线弧长闭式原子校验、换轴/平移不变，
// 脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_PSEUDOSPHERE_OPS = Object.freeze(['pseudosphere3d']);
// 2026-12-24 D111：twohyperboloid3d 双叶双曲面（旋转凸面正曲率 K=c²/W²>0/
// 与单叶双曲面共渐近锥 ρ=(a/c)|z|/顶点主曲率半径 a²/c 原子校验、换轴/平移不变，
// 脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_TWOHYPERBOLOID_OPS = Object.freeze(['twohyperboloid3d']);
// 2026-12-25 D112：dini3d Dini 螺旋伪球面（常负曲率 K≡−1/(a²+b²)、螺旋群等距、
// 渐近方向 dv/du=a sin v/(b±q)、母曳物线切线截轴长恒 a、面积与总曲率闭式原子校验，
// 换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_DINI_OPS = Object.freeze(['dini3d']);
// 2026-12-25 D113：kleinbottle3d 克莱因瓶（不可定向无边界闭曲面、8 字浸入、
// P(u+2π,v)=P(u,−v) 与 N 反号、自交双重点圆、χ=0 总曲率归零原子校验，
// 换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_KLEINBOTTLE_OPS = Object.freeze(['kleinbottle3d']);
// 2026-12-25 D114：romansurface3d 罗马曲面（Steiner 罗马曲面 / RP² 浸入、3 条二重线、6 个 pinch 点、
// 原点三重点、隐式 x²y²+y²z²+z²x²=a xyz、Gauss–Bonnet ∫∫K dA=2πχ=2π 原子校验，换轴/平移不变，
// 脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_ROMANSURFACE_OPS = Object.freeze(['romansurface3d']);
// 2026-12-25 D115：scherk3d Scherk 第一曲面（双周期极小曲面、隐式图面 ln|cos(x/a)/cos(y/a)|、
// 渐近线闭式 asinh(tan v)∓asinh(tan u)=const、曲面内直线族、单胞腔总曲率 −2π 原子校验，
// 换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_SCHERK_OPS = Object.freeze(['scherk3d']);
// 2026-12-26 D116：scherk2nd3d Scherk 第二曲面（隐式 sin(z/a)=sinh(x/a)sinh(y/a)、
// (tanh u,tanh v) 开放单位圆盘域、半球面高斯映射、两条正交坐标轴直线、z 向 2πa 周期与
// πa/2 反射对称、全曲面总曲率 −2π 原子校验，换轴/平移不变，脏输入原子拒绝）。
// 单独成组、不并入任何历史契约常量。
export const BOARD3D_SCHERK2ND_OPS = Object.freeze(['scherk2nd3d']);
// 2026-12-26 D117：cleliacurve3d 克利利亚曲线（球面 |P|=R、闭合 P(t+2πp)=P(t)、
// 纬度-经度线性 φ=(q/p)θ、解析一二三阶导与 Frenet 标架/曲率/挠率闭式、Meusnier
// κ(N·er)=−1/R、κ≥1/R、椭圆积分弧长与 Fenchel 总曲率原子校验，换轴/平移不变，
// 脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_CLELIA_OPS = Object.freeze(['cleliacurve3d']);
// 2026-12-26 D118：villarceau3d 环面 Villarceau 圆（双切平面斜截圆、半径恒 R、
// 倾角 α=arcsin(r/R)、交角 2α、两族叶状结构、双切点法向平行、κ≡1/R 与 τ≡0
// 原子校验，换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_VILLARCEAU_OPS = Object.freeze(['villarceau3d']);

// 2026-12-26 D119：toruslink3d 环面链环 T(p,q)（非互质 d=gcd(p,q)≥2 条两两不相交分支、
// 各分支 (p/d,q/d) 型、两两环绕数 |Lk|=pq/d²、Hopf 链环 T(2,2)、分支闭合与绕数、
// 解析一二三阶导与中心差分 Frenet/κ/τ、Simpson 与折线弧长、最小间距 > 0 原子校验，
// 换轴/平移不变，脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_TORUSLINK_OPS = Object.freeze(['toruslink3d']);

// 2026-12-27 D120：conjugateenneper3d 共轭恩内佩尔曲面 / Weierstrass 伴随族
// （P_θ=cosθ·P_E+sinθ·P_C、第一基本形式 E=G=Q²/F=0 与 θ 无关 ⇒ 全族局部等距、
// 共享高斯映射 N=(−2u,2v,1−ρ²)/Q、e=2cosθ/f=2sinθ/g=−2cosθ、H≡0/K=−4/Q⁴、
// 渐近方向 ψ=θ/2+π/4+kπ/2、面积与总曲率闭式原子校验，换轴/平移不变，
// 脏输入原子拒绝）。单独成组、不并入任何历史契约常量。
export const BOARD3D_CONJ_ENNEPER_OPS = Object.freeze(['conjugateenneper3d']);

// 2026-12-27 D121：boysurface3d Boy 曲面 / Bryant–Kusner 参数化
// （P(w)=a·g/|g|²、对合 P(w)=P(−1/w*) ⇒ RP² 无边界浸入、边界对径粘合、
// 三重旋转对称 P(ζw)=R_z(−120°)P(w)、三重点原像 w_k=r ζ^k ⇒ 唯一三重点 O 且无 pinch、
// 共形 E=G/F=0、面积 29.40104 a²、Gauss–Bonnet ∫K dA=2π、Willmore ∫H² dA=12π，
// 64×128/128×256 极坐标中点法 + Richardson 原子校验，换轴/平移不变，脏输入原子拒绝）。
export const BOARD3D_BOY_OPS = Object.freeze(['boysurface3d']);

// 2026-12-27 D122：crosscap3d 交叉帽 / 实射影平面 RP² 四次浸入
// （球面 F(A,B,C)=(BC,2AB,A²−B²)、F(−p)=F(p) ⇒ RP²、隐式四次方程、
// 两处 Whitney 伞 pinch 点 + 唯一自交线段、过 z 轴椭圆截口族、
// 面积 8.629004 a²，对映/隐式/秩/自交/椭圆/面积两级 Richardson 原子校验，
// 换轴/平移不变，脏输入原子拒绝）。
export const BOARD3D_CROSSCAP_OPS = Object.freeze(['crosscap3d']);

// 2026-12-28 D123：torusgeodesic3d 环面测地线 / Clairaut 守恒 ρ²u′=c、κ_g≡0、
// (p,q) 闭合条件 Δu=2πp/q（q 周期闭合）、RK4 与无奇性 Simpson 积分交叉核对、
// 12 点中心差分测地曲率原子校验，换轴/平移不变，脏输入原子拒绝。
export const BOARD3D_TORUSGEODESIC_OPS = Object.freeze(['torusgeodesic3d']);

// 2026-12-28 D124：torusgeodesiclink3d 环面测地线链环 / 非互质 (p,q) 多分支真正测地线，
// d=gcd(p,q)≥2 条穿越型闭合测地线绕 z 轴旋转 2πk/q，两两不相交、|Lk|=p′q′、等长；
// Clairaut 守恒、单位速度、环面隐式、测地曲率 κ_g≡0、闭合与环绕数原子校验。
export const BOARD3D_TORUSGEODESICLINK_OPS = Object.freeze(['torusgeodesiclink3d']);

// 2026-12-28 D125：whitneyumbrella3d 惠特尼伞 / RP² 浸入奇点局部规范形，
// P(u,v)=(au,auv,av²)、隐式 a y²=x²z、唯一 pinch 点 O、自交半直线 P(0,v)=P(0,−v)、
// 两叶法向夹角 2arctan(1/v)、解析 K/H 与中心差分、截面双直线与面积收敛原子校验。
export const BOARD3D_WHITNEY_OPS = Object.freeze(['whitneyumbrella3d']);

// 2026-12-29 D126：unduloid3d Delaunay 波节面 / 椭圆滚动常平均曲率旋转面，
// H≡1/(2a)、首积分 ρcosφ−ρ²/(2a)=b²/(2a)、周期=滚动椭圆周长、解析/差分曲率与面积体积收敛原子校验。
export const BOARD3D_UNDULOID_OPS = Object.freeze(['unduloid3d']);

// 2026-12-29 D127：nodoid3d Delaunay 悬节面 / 双曲滚动自交常平均曲率旋转面，
// H≡1/(2a)、首积分 ρcosφ−ρ²/(2a)=−b²/(2a)、E≡a²、相邻周期自交环与解析/差分曲率原子校验。
export const BOARD3D_NODOID_OPS = Object.freeze(['nodoid3d']);

// 2026-12-29 D128：bour3d Bour 极小曲面（k=2 / Weierstrass f=1, g=w²），
// H≡0、K=−16|w|²/[a²(1+|w|⁴)⁴]、∫∫K dA=−8π、三重对称与 3 条渐近直线原子校验。
export const BOARD3D_BOUR_OPS = Object.freeze(['bour3d']);

// 2026-12-29 D129：dupincyclide3d Dupin 圆纹曲面（环面球面反演），
// 保角正交、两族主曲率线全为圆弧、四次隐式与两级面积积分原子校验。
export const BOARD3D_DUPINCYCLIDE_OPS = Object.freeze(['dupincyclide3d']);

// 2026-12-30 D130：pluckerconoid3d Plücker 锥面（直纹三次曲面），
// 直纹性 P_vv≡0、正交网、分布参数、K≤0、通用与三次隐式、扭母线与面积守恒原子校验。
export const BOARD3D_PLUCKERCONOID_OPS = Object.freeze(['pluckerconoid3d']);

// 2026-12-30 D131：cayleyruledcubic3d Cayley 三次直纹面（射影模型 X₀X₁X₂−X₁³−X₀²X₃=0 的仿射片），
// 直纹性 P_vv≡0、三次隐式 a²c·x·y−b·c·x³−a³b·z=0、∇F=−a²(P_u×P_v)、K≤0 与两级面积守恒原子校验。
export const BOARD3D_CAYLEY_OPS = Object.freeze(['cayleyruledcubic3d']);

// 2026-12-30 D132：wallisconicaledge3d Wallis 锥刃（右直纹锥面），
// 直纹性 P_vv≡0、正交网 F≡0、四次隐式与梯度-法向恒等式、K≤0 与两级面积守恒原子校验。
export const BOARD3D_WALLIS_OPS = Object.freeze(['wallisconicaledge3d']);

// 2026-12-30 D133：bohemiandome3d 波希米亚穹顶（两族圆四次曲面），
// 两族圆、四次隐式与 ∇F=8yN₀、解析 H/K、四奇点与 y=0 自交双曲线、两级面积守恒原子校验。
export const BOARD3D_BOHEMIAN_OPS = Object.freeze(['bohemiandome3d']);

// 2026-12-31 D134：monkeysaddle3d 猴鞍面（三次 Monge 图、指数 −2 退化鞍点），
// 三条过原点直母线/渐近线、隐式梯度=N₀/r、解析 H/K 与 Monge/差分双重交叉核对、面积闭式原子校验。
export const BOARD3D_MONKEY_OPS = Object.freeze(['monkeysaddle3d']);

// 2026-12-31 D135：tesseract3d 四维超立方体（8-cell）3D Schlegel 投影与 4D 双旋转，
// 16 顶点/32 棱/24 面/8 胞、广义欧拉示性数 0、内外立方体边长比与径向共点、
// 对偶 16-cell 与双旋转保距原子校验。
export const BOARD3D_TESSERACT_OPS = Object.freeze(['tesseract3d']);

// 2026-12-31 D136：sixteencell3d 正十六胞体（16-cell / 4D cross-polytope）3D Schlegel 投影与 4D 双旋转，
// 8 顶点/24 棱/32 正三角面/16 正四面体胞、广义欧拉示性数 0、超体积 2a⁴/3、
// 对偶 8-cell 与内外四面体反演比 −s 及双旋转保距原子校验。
export const BOARD3D_SIXTEENCELL_OPS = Object.freeze(['sixteencell3d']);

// 2026-12-31 D137：twentyfourcell3d 正二十四胞体（24-cell / icositetrachoron）3D Schlegel 投影与 4D 双旋转，
// 24 顶点/96 棱/96 正三角面/24 正八面体胞、自对偶、广义欧拉示性数 0、超体积 2a⁴、
// 内外八面体反演比 −s 与双旋转保距原子校验。
export const BOARD3D_TWENTYFOURCELL_OPS = Object.freeze(['twentyfourcell3d']);

// 2027-01-01 D138：sixhundredcell3d 正六百胞体（600-cell / hecatonicosachoron）3D Schlegel 投影与 4D 双旋转，
// 120 顶点/720 棱长 a/φ/1200 正三角面/600 正四面体胞、对偶 120-cell、双欧拉示性数 0、
// 超体积 25(√5−1)a⁴/8、外胞 t=1 与对径反演 Π(−p)=−s(p)·Π(p) 及双旋转保距原子校验。
export const BOARD3D_SIXHUNDREDCELL_OPS = Object.freeze(['sixhundredcell3d']);

// 2027-01-01 D139：onehundredtwentycell3d 正一百二十胞体（120-cell / hecatonicosachoron）3D Schlegel 投影与 4D 双旋转，
// 600 顶点/1200 棱长 a/(φ²√2)/720 正五边形面/120 正十二面体胞、对偶 600-cell 120/720/1200/600、
// 双欧拉示性数 0、超体积 30(15+7√5)ℓ³h/4、外胞 t=1 与对径反演 Π(−p)=−s(p)·Π(p) 及双旋转保距原子校验。
export const BOARD3D_ONEHUNDREDTWENTYCELL_OPS = Object.freeze(['onehundredtwentycell3d']);

// 2027-01-01 D140：clebschcubic3d Clebsch 对角三次曲面（P⁴ 中 ΣXᵢ=0、ΣXᵢ³=0，S₅ 对称），
// F=x³+y³+z³+1−(x+y+z+1)³=0、光滑性（∇F=0 候选最小 |F|=3/4）、
// 27 条直线（15 实 + 12 复；12 条仿射实直线 F(P₀+t·d)≡0）与 S₃ 对称原子校验。
export const BOARD3D_CLEBSCH_OPS = Object.freeze(['clebschcubic3d']);

// 2027-01-01 D141：hopffibration3d Hopf 纤维族（S³_R 上 h(z₁,z₂)=(2z₁z̄₂/R², (|z₁|²−|z₂|²)/R²)∈S²），
// 北极立体投影把复直线 A·x=B·x=0 变为球面/平面交圆（南极过投影极投为 z 轴直线），
// Hopf 映射守恒、解析圆与全部纤维对链接数 |Lk|=1 原子校验。
export const BOARD3D_HOPF_OPS = Object.freeze(['hopffibration3d']);

// 2027-01-02 D142：pentachoron3d 正五胞体（5-cell / 4-simplex）的 3D Schlegel 投影与
// 4D 双旋转；V=5/E=10/F=10/C=5、自对偶、广义欧拉示性数 0、超体积 25√5a⁴/384，
// 补齐 6 个 4D 凸正多胞体投影家族闭环。
export const BOARD3D_PENTACHORON_OPS = Object.freeze(['pentachoron3d']);

// 2027-01-02 D143：darbouxcyclide3d Darboux 圆纹曲面（四次隐式 + 两族解析圆），
// S³ 双直纹二次锥面截口经北极立体投影；k=1 为 Dupin 正交特例，k≠1 为广义非 Dupin。
export const BOARD3D_DARBOUX_OPS = Object.freeze(['darbouxcyclide3d']);

// 2027-01-02 D144：kusner3d Kusner 二面体对称极小曲面族与 Morin / Boy 反演 Willmore 曲面；
// Weierstrass 零导 Φ'·Φ'=0、2p 平面端共点于原点、反演能量 𝒲=8πp（p 奇 RP² 商 4πp）。
export const BOARD3D_KUSNER_OPS = Object.freeze(['kusner3d']);

// 2027-01-02 D145：henneberg3d Henneberg 极小曲面（不可定向 RP² 去点商、
// 两条正交直母线 y=±x,z=0、Neile 半立方抛物线测地线、K dA=−sech²u du dv）。
export const BOARD3D_HENNEBERG_OPS = Object.freeze(['henneberg3d']);

export const BOARD3D_BGS = Object.freeze(['white', 'beige', 'dark']);

const DEFAULT_COLOR = '#4f6bed';
const DEFAULT_LABEL_COLOR = '#1f2937';

/* ---------------- 纯函数校验工具 ---------------- */


function vec3(v, def) {
  if (!Array.isArray(v) || v.length !== 3) return def.slice();
  const out = v.map(num);
  return out.every((x) => x !== null) ? out : def.slice();
}



function scale3(v) {
  return vec3(v, [1, 1, 1]).map((x) => Math.max(0.05, x));
}

/** 只保留该 type 允许的几何参数键，且值必须是有限数值 */
function paramsFor(type, raw) {
  const out = {};
  const keys = BOARD3D_PARAM_KEYS[type] || [];
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const k of keys) {
      const n = num(raw[k]);
      if (n !== null) out[k] = n;
    }
  }
  return out;
}


/** 把 AI 命令规范化成画板对象（不做副作用） */
export function normalizeBoard3DObject(cmd, forcedType) {
  const type = forcedType || cmd.type;
  if (!BOARD3D_PARAM_KEYS[type]) return null;
  const isLabel = type === 'label';
  const obj = {
    id: isId(cmd.id) ? cmd.id : '',
    type,
    text: isLabel ? String(cmd.text == null ? '标注' : cmd.text).slice(0, 40) : '',
    color: color(cmd.color, isLabel ? DEFAULT_LABEL_COLOR : DEFAULT_COLOR),
    opacity: isLabel ? 1 : opacity(cmd.opacity),
    pos: vec3(cmd.pos, [0, 0, 0]),
    rot: isLabel ? [0, 0, 0] : vec3(cmd.rot, [0, 0, 0]),
    scale: isLabel ? [1, 1, 1] : scale3(cmd.scale),
    p: paramsFor(type, cmd.params),
  };
  return obj;
}

/** 从画板状态生成给 LLM 的「当前对象」摘要（纯函数，可无头测） */
export function describeBoard3DState(state) {
  const objs = state && Array.isArray(state.objects) ? state.objects : [];
  if (!objs.length) return '（空场景，还没有任何立体对象）';
  return objs
    .map((o) => {
      const pos = Array.isArray(o.pos) ? o.pos.map((n) => Math.round(Number(n) * 100) / 100).join(',') : '';
      const text = o.text ? ` "${String(o.text).slice(0, 20)}"` : '';
      return `${o.id}(${o.type}@[${pos}]${text})`;
    })
    .join('，')
    .slice(0, 1000);
}

/* ---------------- 执行器 ---------------- */

/**
 * 执行一批 3D 命令。
 * @param {Array}  commands  AI 返回的 commands 数组
 * @param {Object} api       注入的画板接口：
 *   getState() -> { objects, view }；add(obj) -> id|null；update(id, patch) -> bool；
 *   remove(id) -> bool；clear()；setView(patch)；resetView()
 * @param {Object} options   { maxCommands = 120 }
 * @returns {Array} 与 commands 一一对应的结果 `{ op, ok, id?, error? }`
 */
export function applyBoard3DCommands(commands, api, options = {}) {
  const results = [];
  const list = Array.isArray(commands) ? commands : [];
  const maxCommands = Number.isFinite(options.maxCommands) ? options.maxCommands : 120;
  const a = api || {};
  const call = (name, ...args) => {
    if (typeof a[name] !== 'function') throw new Error(`画板接口缺少 ${name}()`);
    return a[name](...args);
  };

  let initial = [];
  try { initial = (a.getState ? a.getState() : {}).objects || []; } catch (_) { initial = []; }
  const known = new Set(initial.map((o) => o && o.id).filter(Boolean));
  // 记录每个 id 的图元类型：既含场景里已有的对象，也含刚 add3d 的对象，
  // 这样「同一轮先 add3d 再 update3d 改 params」也能正确校验参数键。
  const types = new Map();
  initial.forEach((o) => { if (o && o.id) types.set(o.id, o.type); });
  let autoSeq = 0;

  for (let i = 0; i < list.length; i++) {
    if (i >= maxCommands) {
      results.push({ op: '?', ok: false, error: `命令数超过上限 ${maxCommands}` });
      continue;
    }
    const cmd = list[i] && typeof list[i] === 'object' ? list[i] : {};
    const op = typeof cmd.op === 'string' ? cmd.op : '';
    try {
      switch (op) {
        case 'add3d':
        case 'label3d': {
          const type = op === 'label3d' ? 'label' : cmd.type;
          if (!BOARD3D_PARAM_KEYS[type]) {
            results.push({ op, ok: false, error: `未知图元类型 ${String(type)}` });
            break;
          }
          const obj = normalizeBoard3DObject(cmd, type);
          if (!obj) { results.push({ op, ok: false, error: '对象规范化失败' }); break; }
          if (!obj.id) obj.id = `b3d_auto_${++autoSeq}`;
          if (known.has(obj.id)) {
            results.push({ op, ok: false, id: obj.id, error: 'id 已存在，请换一个唯一 id（不要用 update3d 之外的方式覆盖）' });
            break;
          }
          call('add', obj);
          known.add(obj.id);
          types.set(obj.id, type);
          results.push({ op, ok: true, id: obj.id, type });
          break;
        }
        case 'update3d': {
          const id = cmd.id;
          if (!isId(id) || !known.has(id)) {
            results.push({ op, ok: false, id, error: '要修改的对象 id 不存在' });
            break;
          }
          const patch = {};
          for (const k of ['text', 'color', 'opacity', 'pos', 'rot', 'scale']) {
            if (cmd[k] === undefined) continue;
            if (k === 'pos' || k === 'rot') patch[k] = vec3(cmd[k], [0, 0, 0]);
            else if (k === 'scale') patch[k] = scale3(cmd[k]);
            else if (k === 'color') patch[k] = color(cmd[k], DEFAULT_COLOR);
            else if (k === 'opacity') patch[k] = opacity(cmd[k]);
            else if (k === 'text') patch[k] = String(cmd[k]).slice(0, 40);
          }
          if (cmd.params && typeof cmd.params === 'object') {
            const keys = BOARD3D_PARAM_KEYS[types.get(id) || ''] || [];
            const p = {};
            for (const k of keys) { const n = num(cmd.params[k]); if (n !== null) p[k] = n; }
            if (Object.keys(p).length) patch.params = p;
          }
          if (!Object.keys(patch).length) {
            results.push({ op, ok: false, id, error: '没有可修改的字段' });
            break;
          }
          const okPatch = call('update', id, patch);
          results.push(okPatch === false
            ? { op, ok: false, id, error: '画板未找到该对象' }
            : { op, ok: true, id });
          break;
        }
        case 'remove3d': {
          const id = cmd.id;
          if (!isId(id) || !known.has(id)) {
            results.push({ op, ok: false, id, error: '要删除的对象 id 不存在' });
            break;
          }
          const okDel = call('remove', id);
          if (okDel !== false) { known.delete(id); types.delete(id); }
          results.push(okDel === false
            ? { op, ok: false, id, error: '画板删除失败' }
            : { op, ok: true, id });
          break;
        }
        case 'clear3d': {
          call('clear');
          known.clear();
          types.clear();
          results.push({ op, ok: true });
          break;
        }
        case 'view3d': {
          const patch = {};
          if (cmd.bg !== undefined) {
            if (!BOARD3D_BGS.includes(cmd.bg)) {
              results.push({ op, ok: false, error: `背景只支持 ${BOARD3D_BGS.join('/')}` });
              break;
            }
            patch.bg = cmd.bg;
          }
          for (const k of ['axes', 'grid']) {
            if (typeof cmd[k] === 'boolean') patch[k] = cmd[k];
          }
          if (!Object.keys(patch).length) {
            results.push({ op, ok: false, error: '没有可设置的视图项（bg/axes/grid）' });
            break;
          }
          call('setView', patch);
          results.push({ op, ok: true });
          break;
        }
        case 'reset3d': {
          call('resetView');
          results.push({ op, ok: true });
          break;
        }
        case 'measure3d': {
          // 只读量测：读「当前」状态而非循环开始时的快照，
          // 这样同一批命令里先 add3d / label3d 再量测刚建好的对象也能按 id 解析到。
          // 不要求 WebGL 就绪（getState 失败时降级为空场景，整批命令不中断）。
          let state = {};
          try { state = (a.getState ? a.getState() : {}) || {}; } catch (_) { state = {}; }
          const r = resolveMeasure3D(cmd, state);
          let label = null;
          // annotate:true 时额外落一个 label3d（量测默认只读；仅 annotate 显式开启写标注）。
          // 结果锚点由 measureToLabelSpec 给出：距离→两端中点、夹角→顶点、中点→中点自身。
          if (r.ok && cmd.annotate === true) {
            const spec = measureToLabelSpec(r);
            if (spec) {
              const labelId = `b3d_m_${++autoSeq}`;
              const labelObj = normalizeBoard3DObject(
                { id: labelId, type: 'label', text: spec.text, pos: spec.pos }, 'label');
              call('add', labelObj);
              known.add(labelId);
              types.set(labelId, 'label');
              label = { id: labelId, pos: spec.pos.slice(), text: spec.text };
            }
          }
          results.push(r.ok
            ? { op, ok: true, kind: r.kind, value: r.value, unit: r.unit, ids: r.ids, text: r.text, label }
            : { op, ok: false, error: r.error });
          break;
        }
        case 'transform3d': {
          // 2026-11-15 D8：ids 批量写法。不新增 op，单 id 路径完整保留在下方。
          // 校验阶段原子性：任一 id 不存在 / 非法 / 重复 / 增量脏 → 整条拒绝，零副作用。
          if (Array.isArray(cmd.ids)) {
            const ids = cmd.ids;
            const badId = ids.find((id) => typeof id !== 'string' || !isId(id) || !known.has(id));
            if (!ids.length || badId !== undefined) {
              results.push({ op, ok: false, ids, error: !ids.length
                ? 'ids 不能为空数组'
                : `要变换的对象 id 不存在：${String(badId)}` });
              break;
            }
            let batchState = {};
            try { batchState = (a.getState ? a.getState() : {}) || {}; } catch (_) { batchState = {}; }
            const r = resolveTransform3DBatch(cmd, batchState);
            if (!r.ok) {
              results.push({ op, ok: false, ids, error: r.error });
              break;
            }
            // 解析成功后逐 id 写入；api 侧失败如实分项汇报，不伪装成整批成功。
            const applied = [];
            const failed = [];
            for (const item of r.items) {
              const okPatch = call('update', item.id, item.patch);
              if (okPatch === false) failed.push({ id: item.id, error: '画板未找到该对象' });
              else applied.push({ id: item.id, fields: item.fields, patch: item.patch });
            }
            results.push({
              op, ok: failed.length === 0, ids: r.ids, batch: true, applied,
              ...(failed.length ? { failed } : {}),
            });
            break;
          }
          // 相对变换：读「当前」状态里该对象的 pos/rot/scale 再叠加增量，
          // 这样同一批命令里先 add3d 再 transform3d 也能作用于刚建好的对象。
          // 与 measure3d 同口径：getState 缺失 / 抛错时降级为空场景，整批命令不中断。
          if (!isId(cmd.id) || !known.has(cmd.id)) {
            results.push({ op, ok: false, id: cmd.id, error: '要变换的对象 id 不存在' });
            break;
          }
          let state = {};
          try { state = (a.getState ? a.getState() : {}) || {}; } catch (_) { state = {}; }
          const r = resolveTransform3D(cmd, state);
          if (!r.ok) {
            results.push({ op, ok: false, id: cmd.id, error: r.error });
            break;
          }
          const okPatch = call('update', r.id, r.patch);
          results.push(okPatch === false
            ? { op, ok: false, id: r.id, error: '画板未找到该对象' }
            : { op, ok: true, id: r.id, fields: r.fields, patch: r.patch });
          break;
        }
        case 'duplicate3d': {
          // 2026-11-16 D9：从「当前」状态按源 id 读对象再克隆，
          // 与 measure3d / transform3d 同口径：getState 缺失 / 抛错降级为空场景，整批不中断。
          let dupState = {};
          try { dupState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dupState = {}; }
          const r = resolveDuplicate3D(cmd, dupState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            // 目标 id 若已被命令占用，跳过（不改已有对象）
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type, pos: item.pos });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            source: cmd.id, count: r.items.length, created,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'radial3d': {
          // 2026-11-16 D10：环形阵列，与 duplicate3d 同口径——从「当前」状态按源 id 读对象，
          // getState 缺失 / 抛错降级为空场景，整批不中断。
          let radState = {};
          try { radState = (a.getState ? a.getState() : {}) || {}; } catch (_) { radState = {}; }
          const r = resolveRadial3D(cmd, radState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type, pos: item.pos, rot: item.rot });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            source: cmd.id, count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'mirror3d': {
          // 2026-11-16 D11：镜像复制，与 duplicate3d / radial3d 同口径——
          // 从「当前」状态按源 id 读对象，getState 缺失 / 抛错降级为空场景，整批不中断。
          let mirState = {};
          try { mirState = (a.getState ? a.getState() : {}) || {}; } catch (_) { mirState = {}; }
          const r = resolveMirror3D(cmd, mirState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const item = r.items[0];
          if (known.has(item.id)) {
            results.push({ op, ok: false, id: item.id, error: 'id 已存在' });
            break;
          }
          const addOk = call('add', item);
          if (addOk === null || addOk === false) {
            results.push({ op, ok: false, id: item.id, error: '画板新建失败' });
            break;
          }
          known.add(item.id);
          types.set(item.id, item.type);
          results.push({
            op, ok: true, source: cmd.id,
            created: [{ id: item.id, type: item.type, pos: item.pos, rot: item.rot }],
            meta: r.meta,
          });
          break;
        }
        case 'grid3d': {
          // 2026-11-17 D12：矩形 / 立体网格阵列，与 radial3d / mirror3d 同口径——
          // 从「当前」状态按源 id 读对象，getState 缺失 / 抛错降级为空场景，整批不中断。
          let gridState = {};
          try { gridState = (a.getState ? a.getState() : {}) || {}; } catch (_) { gridState = {}; }
          const r = resolveGrid3D(cmd, gridState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type, pos: item.pos, rot: item.rot });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            source: cmd.id, count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'align3d': {
          // 2026-11-19 D18：多轴同时对齐（axes:[{axis,mode,to?,start?,end?},...]）——不是新 op。
          // 与下方 D13 单轴写法共用同一 known 校验 / getState 降级 / 逐项 update 口径；
          // 仅当命令显式带 axes 时走此分支，历史单轴路径逐字未动、零回归。
          if (Object.prototype.hasOwnProperty.call(cmd, 'axes')) {
            const ids = cmd.ids;
            if (!Array.isArray(ids) || !ids.length) {
              results.push({ op, ok: false, error: 'ids 必须是非空对象 id 数组' });
              break;
            }
            const badId = ids.find((id) => typeof id !== 'string' || !isId(id) || !known.has(id));
            if (badId !== undefined) {
              results.push({ op, ok: false, ids, error: `要对齐的对象 id 不存在：${String(badId)}` });
              break;
            }
            let multiState = {};
            try { multiState = (a.getState ? a.getState() : {}) || {}; } catch (_) { multiState = {}; }
            const mr = resolveAlign3DMultiAxis(cmd, multiState);
            if (!mr.ok) {
              results.push({ op, ok: false, ids, error: mr.error });
              break;
            }
            const applied = [];
            const failed = [];
            for (const item of mr.items) {
              const okPatch = call('update', item.id, item.patch);
              if (okPatch === false) failed.push({ id: item.id, error: '画板未找到该对象' });
              else applied.push({ id: item.id, patch: item.patch });
            }
            results.push({
              op, ok: failed.length === 0 && applied.length > 0,
              ids: mr.meta.ids, axes: mr.meta.axes.map((x) => x.axis), applied, meta: mr.meta,
              ...(failed.length ? { failed } : {}),
            });
            break;
          }
          // 2026-11-17 D13：多对象对齐 / 等距分布，与 transform3d(ids) 同口径——
          // 先按 known 集合原子校验 ids，再从「当前」getState 读对象真实坐标交给纯函数算绝对目标，
          // 逐项 update（只改目标轴，其余字段沿用）；getState 缺失 / 抛错降级为空场景，整批不中断。
          const ids = cmd.ids;
          if (!Array.isArray(ids) || !ids.length) {
            results.push({ op, ok: false, error: 'ids 必须是非空对象 id 数组' });
            break;
          }
          const badId = ids.find((id) => typeof id !== 'string' || !isId(id) || !known.has(id));
          if (badId !== undefined) {
            results.push({ op, ok: false, ids, error: `要对齐的对象 id 不存在：${String(badId)}` });
            break;
          }
          let alignState = {};
          try { alignState = (a.getState ? a.getState() : {}) || {}; } catch (_) { alignState = {}; }
          const r = resolveAlign3D(cmd, alignState);
          if (!r.ok) {
            results.push({ op, ok: false, ids, error: r.error });
            break;
          }
          const applied = [];
          const failed = [];
          for (const item of r.items) {
            const okPatch = call('update', item.id, item.patch);
            if (okPatch === false) failed.push({ id: item.id, error: '画板未找到该对象' });
            else applied.push({ id: item.id, patch: item.patch });
          }
          results.push({
            op, ok: failed.length === 0 && applied.length > 0,
            ids: r.meta.ids, axis: r.meta.axis, mode: r.meta.mode, applied, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'helix3d': {
          // 2026-11-17 D14：空间螺旋线 / 弹簧，参数方程生成一串 line 段（可选采样点）。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，
          // getState 缺失 / 抛错降级为空场景，整批不中断；id 冲突分项失败、如实回报。
          let helixState = {};
          try { helixState = (a.getState ? a.getState() : {}) || {}; } catch (_) { helixState = {}; }
          const r = resolveHelix3D(cmd, helixState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'bezier3d': {
          // 2026-11-17 D15：3D 贝塞尔曲线，de Casteljau 采样生成一串 line 段（可选采样点）。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，
          // getState 缺失 / 抛错降级为空场景，整批不中断；id 冲突分项失败、如实回报。
          let bezState = {};
          try { bezState = (a.getState ? a.getState() : {}) || {}; } catch (_) { bezState = {}; }
          const r = resolveBezier3D(cmd, bezState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'arc3d': {
          // 2026-11-18 D16：3D 空间圆弧，参数方程采样生成一串 line 段（可选采样点）。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，
          // getState 缺失 / 抛错降级为空场景，整批不中断；id 冲突分项失败、如实回报。
          let arcState = {};
          try { arcState = (a.getState ? a.getState() : {}) || {}; } catch (_) { arcState = {}; }
          const r = resolveArc3D(cmd, arcState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'polyhedron3d': {
          // 2026-11-19 D17：3D 正多面体（柏拉图立体），生成「棱 line + 顶点 point + 可选标注 label」。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，
          // getState 缺失 / 抛错降级为空场景，整批不中断；id 冲突分项失败、如实回报。
          let polyState = {};
          try { polyState = (a.getState ? a.getState() : {}) || {}; } catch (_) { polyState = {}; }
          const r = resolvePolyhedron3D(cmd, polyState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'revolve3d': {
          // 2026-11-19 D19：3D 旋转体 / 回转面，一条母线 profile 绕轴旋转采样生成一串
          // line 段（经线 + 纬线圈，可选采样点）。不需要源对象；从「当前」getState 读状态
          // 仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，整批不中断；
          // id 冲突分项失败、如实回报。
          let revState = {};
          try { revState = (a.getState ? a.getState() : {}) || {}; } catch (_) { revState = {}; }
          const r = resolveRevolve3D(cmd, revState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'torus3d': {
          // 2026-11-19 D20：3D 圆环面 / 轮胎面，按 R（主圆半径）/ r（管半径）参数方程
          // 采样生成经线圆 + 纬线圈线框（可选采样点）。不需要源对象；从「当前」getState
          // 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，整批不中断；
          // id 冲突分项失败、如实回报。
          let torState = {};
          try { torState = (a.getState ? a.getState() : {}) || {}; } catch (_) { torState = {}; }
          const r = resolveTorus3D(cmd, torState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'ellipsoid3d': {
          // 2026-11-20 D21：3D 椭球，按 a/b/c（极轴与赤道面半轴）参数方程采样生成
          // 经线（子午圈）+ 纬线圈线框（可选采样点）。不需要源对象；从「当前」getState
          // 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，整批不中断；
          // id 冲突分项失败、如实回报。
          let elState = {};
          try { elState = (a.getState ? a.getState() : {}) || {}; } catch (_) { elState = {}; }
          const r = resolveEllipsoid3D(cmd, elState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'capsule3d': {
          // 2026-11-21 D22：3D 胶囊体，按 radius（半径）+ length（两球心距）参数方程采样生成
          // 经线（纵向轮廓）+ 纬线圈（横截面圆）线框（可选采样点）。不需要源对象；从「当前」
          // getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，整批不中断；
          // id 冲突分项失败、如实回报。
          let cpState = {};
          try { cpState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cpState = {}; }
          const r = resolveCapsule3D(cmd, cpState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'tube3d': {
          // 2026-11-22 D23：3D 管道，沿中心路径 path 扫掠半径 radius 的圆截面，
          // 生成横截面圆环 + 沿路径母线线框（可选采样点）。不需要源对象；从「当前」
          // getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，
          // 整批不中断；id 冲突分项失败、如实回报。
          let tbState = {};
          try { tbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tbState = {}; }
          const r = resolveTube3D(cmd, tbState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'prism3d': {
          // 2026-11-22 D24：3D 通用棱柱，给底面顶点 base + 拉伸向量 vector（或 axis+height），
          // 生成底面 + 顶面 + 侧棱线框（可选顶点球与顶点标注）。不需要源对象；从「当前」
          // getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，
          // 整批不中断；id 冲突分项失败、如实回报。
          let prState = {};
          try { prState = (a.getState ? a.getState() : {}) || {}; } catch (_) { prState = {}; }
          const r = resolvePrism3D(cmd, prState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'pyramid3d': {
          // 2026-11-22 D25：3D 通用棱锥，给底面顶点 base + 顶点 apex（或 axis+height），
          // 生成底面 + 侧棱线框（可选顶点球与顶点标注）。不需要源对象；从「当前」
          // getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，
          // 整批不中断；id 冲突分项失败、如实回报。
          let pyState = {};
          try { pyState = (a.getState ? a.getState() : {}) || {}; } catch (_) { pyState = {}; }
          const r = resolvePyramid3D(cmd, pyState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'frustum3d': {
          // 2026-11-22 D26：3D 通用棱台，给底面顶点 base + 相似比 ratio（或显式 top），
          // 生成底面 + 顶面 + 侧棱线框（可选顶点球与顶点标注）。不需要源对象；从「当前」
          // getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，
          // 整批不中断；id 冲突分项失败、如实回报。
          let frState = {};
          try { frState = (a.getState ? a.getState() : {}) || {}; } catch (_) { frState = {}; }
          const r = resolveFrustum3D(cmd, frState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'vector3d': {
          // 2026-11-23 D27：3D 空间向量 / 有向线段箭头，给 from + to 生成杆 + 圆锥箭头线框
          // （可选端点小球与 A/B 标注）。不需要源对象；从「当前」getState 读状态仅用于生成 id
          // 时避让已有对象，getState 缺失 / 抛错降级为空场景，整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let vecState = {};
          try { vecState = (a.getState ? a.getState() : {}) || {}; } catch (_) { vecState = {}; }
          const r = resolveVector3D(cmd, vecState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'cone3d': {
          // 2026-11-23 D28：3D 通用圆锥 / 斜圆锥，给 base + axis + radius + height（或显式 apex）
          // 生成圆底面 + 母线线框（可选顶点/底圈小球与 S/A/B/C 标注）。不需要源对象；从「当前」
          // getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，整批不
          // 中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let coneState = {};
          try { coneState = (a.getState ? a.getState() : {}) || {}; } catch (_) { coneState = {}; }
          const r = resolveCone3D(cmd, coneState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'cylinder3d': {
          // 2026-11-23 D29：3D 通用圆柱 / 斜圆柱，给 base + axis + radius + height（或显式 top）
          // 生成底圈 + 顶圈 + 侧母线线框（可选圆心/圈点小球与 O/A…/A'… 标注）。不需要源对象；从
          // 「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，
          // 整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let cylState = {};
          try { cylState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cylState = {}; }
          const r = resolveCylinder3D(cmd, cylState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'plane3d': {
          // 2026-11-23 D30：3D 任意空间平面面片，给 center + axis（或三点 points 定面）+ width + height
          // 生成边界 + 可选网格 + 法向量线框（可选角点小球与 O/A/B/C/D/n 标注）。不需要源对象；从
          // 「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错降级为空场景，
          // 整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let planeState = {};
          try { planeState = (a.getState ? a.getState() : {}) || {}; } catch (_) { planeState = {}; }
          const r = resolvePlane3D(cmd, planeState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'conefrustum3d': {
          // 2026-11-24 D31：3D 通用圆台 / 斜圆台，给 base + axis + radiusBottom + radiusTop +
          // height（或显式 top）生成下底圈 + 上底圈 + 侧母线线框（可选圆心/圈点小球与 O/A…/A'… 标注）。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错
          // 降级为空场景，整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由
          // default 拒绝。
          let cfmState = {};
          try { cfmState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cfmState = {}; }
          const r = resolveConefrustum3D(cmd, cfmState);
          if (!r.ok) {
            results.push({ op, ok: false, error: r.error });
            break;
          }
          const created = [];
          const failed = [];
          for (const item of r.items) {
            if (known.has(item.id)) { failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: failed.length === 0 && created.length > 0,
            count: r.items.length, created, meta: r.meta,
            ...(failed.length ? { failed } : {}),
          });
          break;
        }
        case 'dihedral3d': {
          // 2026-11-24 D32：3D 空间二面角 / 平面角标注，给 edge + pointA + pointB（或显式 foot）
          // 生成棱线 + 垂足出发的两条垂直棱射线 + 圆弧 + 角度读数（可选端点小球与连线）。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错
          // 降级为空场景，整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由
          // default 拒绝。
          let dhState = {};
          try { dhState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dhState = {}; }
          const dr = resolveDihedral3D(cmd, dhState);
          if (!dr.ok) {
            results.push({ op, ok: false, error: dr.error });
            break;
          }
          const dhCreated = [];
          const dhFailed = [];
          for (const item of dr.items) {
            if (known.has(item.id)) { dhFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dhFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dhCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dhFailed.length === 0 && dhCreated.length > 0,
            count: dr.items.length, created: dhCreated, meta: dr.meta,
            ...(dhFailed.length ? { failed: dhFailed } : {}),
          });
          break;
        }
        case 'lineplane3d': {
          // 2026-11-24 D33：3D 直线与平面所成角，给 line + points（或 center+axis）生成
          // 直线 + 平面面片 + 斜足 + 垂足 + 斜线/垂线/射影 + 圆弧 + 角度读数。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错
          // 降级为空场景，整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由
          // default 拒绝。
          let lpState = {};
          try { lpState = (a.getState ? a.getState() : {}) || {}; } catch (_) { lpState = {}; }
          const lr = resolveLineplane3D(cmd, lpState);
          if (!lr.ok) {
            results.push({ op, ok: false, error: lr.error });
            break;
          }
          const lpCreated = [];
          const lpFailed = [];
          for (const item of lr.items) {
            if (known.has(item.id)) { lpFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { lpFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            lpCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: lpFailed.length === 0 && lpCreated.length > 0,
            count: lr.items.length, created: lpCreated, meta: lr.meta,
            ...(lpFailed.length ? { failed: lpFailed } : {}),
          });
          break;
        }
        case 'pointplane3d': {
          // 2026-11-24 D34：3D 点到平面的距离，给 point + points（或 center+axis）生成
          // 平面面片 + 垂线段 PH + 直角符号 + 可选法向量杆 / 小球 / 距离读数。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错
          // 降级为空场景，整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由
          // default 拒绝。
          let ppState = {};
          try { ppState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ppState = {}; }
          const pr = resolvePointplane3D(cmd, ppState);
          if (!pr.ok) {
            results.push({ op, ok: false, error: pr.error });
            break;
          }
          const ppCreated = [];
          const ppFailed = [];
          for (const item of pr.items) {
            if (known.has(item.id)) { ppFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ppFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ppCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ppFailed.length === 0 && ppCreated.length > 0,
            count: pr.items.length, created: ppCreated, meta: pr.meta,
            ...(ppFailed.length ? { failed: ppFailed } : {}),
          });
          break;
        }
        case 'skewline3d': {
          // 2026-11-25 D35：3D 两条直线的公垂线与距离，给 from1/to1/from2/to2 生成
          // 两条直线 + 公垂线段 MN + M/N 处直角符号 + 可选小球 / 距离读数。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错
          // 降级为空场景，整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由
          // default 拒绝。
          let slState = {};
          try { slState = (a.getState ? a.getState() : {}) || {}; } catch (_) { slState = {}; }
          const sr = resolveSkewline3D(cmd, slState);
          if (!sr.ok) {
            results.push({ op, ok: false, error: sr.error });
            break;
          }
          const slCreated = [];
          const slFailed = [];
          for (const item of sr.items) {
            if (known.has(item.id)) { slFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { slFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            slCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: slFailed.length === 0 && slCreated.length > 0,
            count: sr.items.length, created: slCreated, meta: sr.meta,
            ...(slFailed.length ? { failed: slFailed } : {}),
          });
          break;
        }
        case 'lineangle3d': {
          // 2026-11-25 D36：3D 两空间直线夹角，给 from1/to1/from2/to2 生成
          // 两条直线 + 过 O 平行于 L2 的辅助线 + 两条射线 + 圆弧 + 角度读数。
          // 不需要源对象；从「当前」getState 读状态仅用于生成 id 时避让已有对象，getState 缺失 / 抛错
          // 降级为空场景，整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由
          // default 拒绝。
          let laState = {};
          try { laState = (a.getState ? a.getState() : {}) || {}; } catch (_) { laState = {}; }
          const lar = resolveLineangle3D(cmd, laState);
          if (!lar.ok) {
            results.push({ op, ok: false, error: lar.error });
            break;
          }
          const laCreated = [];
          const laFailed = [];
          for (const item of lar.items) {
            if (known.has(item.id)) { laFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { laFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            laCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: laFailed.length === 0 && laCreated.length > 0,
            count: lar.items.length, created: laCreated, meta: lar.meta,
            ...(laFailed.length ? { failed: laFailed } : {}),
          });
          break;
        }
        case 'pointline3d': {
          // 2026-11-25 D37：3D 点到直线的距离，给 point + from/to 生成空间直线 +
          // 垂线段 PH + 直角符号 + 距离读数。getState 仅供 id 避让、缺失/抛错降级为空场景
          // 整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let plState = {};
          try { plState = (a.getState ? a.getState() : {}) || {}; } catch (_) { plState = {}; }
          const plr = resolvePointline3D(cmd, plState);
          if (!plr.ok) {
            results.push({ op, ok: false, error: plr.error });
            break;
          }
          const plCreated = [];
          const plFailed = [];
          for (const item of plr.items) {
            if (known.has(item.id)) { plFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { plFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            plCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: plFailed.length === 0 && plCreated.length > 0,
            count: plr.items.length, created: plCreated, meta: plr.meta,
            ...(plFailed.length ? { failed: plFailed } : {}),
          });
          break;
        }
        case 'relation3d': {
          // 2026-11-25 D38：3D 平行 / 垂直关系标注，给 line1/line2 或 line+平面
          // 生成 ∥ 记号或 ⊥ 直角符号 + 关系文字。getState 仅供 id 避让、缺失/抛错降级为
          // 空场景整批不中断；id 冲突分项失败、api.add 返回 null/false 分项回报；
          // 2D 命令仍由 default 拒绝。
          let relState = {};
          try { relState = (a.getState ? a.getState() : {}) || {}; } catch (_) { relState = {}; }
          const relr = resolveRelation3D(cmd, relState);
          if (!relr.ok) {
            results.push({ op, ok: false, error: relr.error });
            break;
          }
          const relCreated = [];
          const relFailed = [];
          for (const item of relr.items) {
            if (known.has(item.id)) { relFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { relFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            relCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: relFailed.length === 0 && relCreated.length > 0,
            count: relr.items.length, created: relCreated, meta: relr.meta,
            ...(relFailed.length ? { failed: relFailed } : {}),
          });
          break;
        }
        case 'circumsphere3d': {
          // 2026-11-26 D39：3D 四点外接球，给四个不共面点反求球心与半径，
          // 生成三个正交大圆 + 球心到四顶点半径线段 + 球心/顶点/半径标注。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let csState = {};
          try { csState = (a.getState ? a.getState() : {}) || {}; } catch (_) { csState = {}; }
          const csr = resolveCircumsphere3D(cmd, csState);
          if (!csr.ok) {
            results.push({ op, ok: false, error: csr.error });
            break;
          }
          const csCreated = [];
          const csFailed = [];
          for (const item of csr.items) {
            if (known.has(item.id)) { csFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { csFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            csCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: csFailed.length === 0 && csCreated.length > 0,
            count: csr.items.length, created: csCreated, meta: csr.meta,
            ...(csFailed.length ? { failed: csFailed } : {}),
          });
          break;
        }
        case 'insphere3d': {
          // 2026-11-26 D40：3D 四点内切球，给四个不共面点反求内心与内切球半径，
          // 生成三个正交大圆 + 四面体六棱 + 内心到四个切点半径线段 + 内心/顶点/切点/半径标注。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let isState = {};
          try { isState = (a.getState ? a.getState() : {}) || {}; } catch (_) { isState = {}; }
          const isr = resolveInsphere3D(cmd, isState);
          if (!isr.ok) {
            results.push({ op, ok: false, error: isr.error });
            break;
          }
          const isCreated = [];
          const isFailed = [];
          for (const item of isr.items) {
            if (known.has(item.id)) { isFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { isFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            isCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: isFailed.length === 0 && isCreated.length > 0,
            count: isr.items.length, created: isCreated, meta: isr.meta,
            ...(isFailed.length ? { failed: isFailed } : {}),
          });
          break;
        }
        case 'euler3d': {
          // 2026-11-26 D41：四面体外接球 / 内切球与欧拉不等式标注。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let euState = {};
          try { euState = (a.getState ? a.getState() : {}) || {}; } catch (_) { euState = {}; }
          const eur = resolveEuler3D(cmd, euState);
          if (!eur.ok) {
            results.push({ op, ok: false, error: eur.error });
            break;
          }
          const euCreated = [];
          const euFailed = [];
          for (const item of eur.items) {
            if (known.has(item.id)) { euFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { euFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            euCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: euFailed.length === 0 && euCreated.length > 0,
            count: eur.items.length, created: euCreated, meta: eur.meta,
            ...(euFailed.length ? { failed: euFailed } : {}),
          });
          break;
        }
        case 'centroid3d': {
          // 2026-11-26 D42：四面体重心与四条中线（G 分中线 3:1、四等分体积）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let ctState = {};
          try { ctState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ctState = {}; }
          const ctr = resolveCentroid3D(cmd, ctState);
          if (!ctr.ok) {
            results.push({ op, ok: false, error: ctr.error });
            break;
          }
          const ctCreated = [];
          const ctFailed = [];
          for (const item of ctr.items) {
            if (known.has(item.id)) { ctFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ctFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ctCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ctFailed.length === 0 && ctCreated.length > 0,
            count: ctr.items.length, created: ctCreated, meta: ctr.meta,
            ...(ctFailed.length ? { failed: ctFailed } : {}),
          });
          break;
        }
        case 'solidmetrics3d': {
          // 2026-11-27 D43：正多面体内外接球 / 棱长 / 欧拉公式验证。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let smState = {};
          try { smState = (a.getState ? a.getState() : {}) || {}; } catch (_) { smState = {}; }
          const smr = resolveSolidmetrics3D(cmd, smState);
          if (!smr.ok) {
            results.push({ op, ok: false, error: smr.error });
            break;
          }
          const smCreated = [];
          const smFailed = [];
          for (const item of smr.items) {
            if (known.has(item.id)) { smFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { smFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            smCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: smFailed.length === 0 && smCreated.length > 0,
            count: smr.items.length, created: smCreated, meta: smr.meta,
            ...(smFailed.length ? { failed: smFailed } : {}),
          });
          break;
        }
        case 'sectionsphere3d': {
          // 2026-11-27 D44：平面截球截面圆（球三正交大圆 + 截面平面面片 + 截面圆 +
          // 球心到截面圆心垂线 + 直角符号 + O/O'/R/r/d/关系式标注，r²+d²=R²）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let ssState = {};
          try { ssState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ssState = {}; }
          const ssr = resolveSectionsphere3D(cmd, ssState);
          if (!ssr.ok) {
            results.push({ op, ok: false, error: ssr.error });
            break;
          }
          const ssCreated = [];
          const ssFailed = [];
          for (const item of ssr.items) {
            if (known.has(item.id)) { ssFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ssFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ssCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ssFailed.length === 0 && ssCreated.length > 0,
            count: ssr.items.length, created: ssCreated, meta: ssr.meta,
            ...(ssFailed.length ? { failed: ssFailed } : {}),
          });
          break;
        }
        case 'circumcircle3d': {
          // 2026-11-27 D45：空间不共线三点定圆（三边线框 + 圆闭合环 + 圆心到三顶点半径 +
          // 可选法向示意 + O/A/B/C/R/n 标注，三点到圆心恒等距、采样点共面且距 O 为 R）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let ccState = {};
          try { ccState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ccState = {}; }
          const ccr = resolveCircumcircle3D(cmd, ccState);
          if (!ccr.ok) {
            results.push({ op, ok: false, error: ccr.error });
            break;
          }
          const ccCreated = [];
          const ccFailed = [];
          for (const item of ccr.items) {
            if (known.has(item.id)) { ccFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ccFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ccCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ccFailed.length === 0 && ccCreated.length > 0,
            count: ccr.items.length, created: ccCreated, meta: ccr.meta,
            ...(ccFailed.length ? { failed: ccFailed } : {}),
          });
          break;
        }
        case 'sphericalcap3d': {
          // 2026-11-27 D46：球冠 / 球缺 / 球台（单平面 cap 或双平面 zone，底圆 + 圆盘辐条 +
          // 经线曲母线 + 轴线 + R/d/h/a/V/S 标注，a²=h(2R−h)、S=2πRh、V 两式交叉校验）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let scState = {};
          try { scState = (a.getState ? a.getState() : {}) || {}; } catch (_) { scState = {}; }
          const scr = resolveSphericalcap3D(cmd, scState);
          if (!scr.ok) {
            results.push({ op, ok: false, error: scr.error });
            break;
          }
          const scCreated = [];
          const scFailed = [];
          for (const item of scr.items) {
            if (known.has(item.id)) { scFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { scFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            scCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: scFailed.length === 0 && scCreated.length > 0,
            count: scr.items.length, created: scCreated, meta: scr.meta,
            ...(scFailed.length ? { failed: scFailed } : {}),
          });
          break;
        }
        case 'spheresector3d': {
          // 2026-11-27 D47：球扇形 / 球锥（球心为锥顶 + 球冠曲面为顶，底圆 + 圆盘辐条 +
          // 球心直母线 + 球冠曲母线 + 轴线 + R/d/h/a/S/V 标注，V=2πR²h/3=V_cap+V_cone、
          // S=2πRh+πaR、a²=h(2R−h)）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let ssState = {};
          try { ssState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ssState = {}; }
          const ssr = resolveSpheresector3D(cmd, ssState);
          if (!ssr.ok) {
            results.push({ op, ok: false, error: ssr.error });
            break;
          }
          const ssCreated = [];
          const ssFailed = [];
          for (const item of ssr.items) {
            if (known.has(item.id)) { ssFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ssFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ssCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ssFailed.length === 0 && ssCreated.length > 0,
            count: ssr.items.length, created: ssCreated, meta: ssr.meta,
            ...(ssFailed.length ? { failed: ssFailed } : {}),
          });
          break;
        }
        case 'sphericalwedge3d': {
          // 2026-11-28 D48：球楔 / 球瓣（两过球心大圆平面夹角切出的那一瓣，
          // 公共棱直径 + 两个半大圆侧面 + 球面曲楔面 + R/α/V/S 标注，
          // V=2αR³/3、S曲=2αR²、S侧=πR²、S=S曲+πR²、V=R·S曲/3）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let swState = {};
          try { swState = (a.getState ? a.getState() : {}) || {}; } catch (_) { swState = {}; }
          const swr = resolveSphericalwedge3D(cmd, swState);
          if (!swr.ok) {
            results.push({ op, ok: false, error: swr.error });
            break;
          }
          const swCreated = [];
          const swFailed = [];
          for (const item of swr.items) {
            if (known.has(item.id)) { swFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { swFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            swCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: swFailed.length === 0 && swCreated.length > 0,
            count: swr.items.length, created: swCreated, meta: swr.meta,
            ...(swFailed.length ? { failed: swFailed } : {}),
          });
          break;
        }
        case 'spheresphere3d': {
          // 2026-11-28 D49：两球相交公共圆（两球心连线 + 交圆 + 交平面圆盘 +
          // 两球心到交圆上同一点的半径 + 直角符号 + r1/r2/d/x/a 标注，
          // a²=r1²−x²=r2²−(d−x)²、交圆点恒在两球面且恒在交平面）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let ssState = {};
          try { ssState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ssState = {}; }
          const ssr = resolveSphereSphere3D(cmd, ssState);
          if (!ssr.ok) {
            results.push({ op, ok: false, error: ssr.error });
            break;
          }
          const ssCreated = [];
          const ssFailed = [];
          for (const item of ssr.items) {
            if (known.has(item.id)) { ssFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ssFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ssCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ssFailed.length === 0 && ssCreated.length > 0,
            count: ssr.items.length, created: ssCreated, meta: ssr.meta,
            ...(ssFailed.length ? { failed: ssFailed } : {}),
          });
          break;
        }
        case 'sectioncylinder3d': {
          // 2026-11-28 D50：平面截圆柱截面椭圆（圆柱上下底 + 侧母线 + 截面椭圆环 +
          // 辐条 + 柱轴/法向 + 长短轴半径 + 直角符号 + r/θ/a/b/S 标注，
          // a=radius/sinθ、S=πab=πr²/sinθ，椭圆点恒在柱面且恒在截面内）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let sciState = {};
          try { sciState = (a.getState ? a.getState() : {}) || {}; } catch (_) { sciState = {}; }
          const scir = resolveSectionCylinder3D(cmd, sciState);
          if (!scir.ok) {
            results.push({ op, ok: false, error: scir.error });
            break;
          }
          const sciCreated = [];
          const sciFailed = [];
          for (const item of scir.items) {
            if (known.has(item.id)) { sciFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { sciFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            sciCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: sciFailed.length === 0 && sciCreated.length > 0,
            count: scir.items.length, created: sciCreated, meta: scir.meta,
            ...(sciFailed.length ? { failed: sciFailed } : {}),
          });
          break;
        }
        case 'sectioncone3d': {
          // 2026-11-29 D51：平面截圆锥截面椭圆（圆锥底圈 + 侧母线 + 截面椭圆环 +
          // 辐条 + 锥轴/法向 + 长短轴半径 + 直角符号 + α/θ/a/b/S 标注，
          // a=distance·sinθ·sinα·cosα/(cos²α−cos²θ)、b=distance·sinθ·sinα/√(cos²α−cos²θ)、
          // S=πab，椭圆点恒在锥面且恒在截面内；θ≤α 抛物线/双曲线拒绝）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let scnState = {};
          try { scnState = (a.getState ? a.getState() : {}) || {}; } catch (_) { scnState = {}; }
          const scnr = resolveSectionCone3D(cmd, scnState);
          if (!scnr.ok) {
            results.push({ op, ok: false, error: scnr.error });
            break;
          }
          const scnCreated = [];
          const scnFailed = [];
          for (const item of scnr.items) {
            if (known.has(item.id)) { scnFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { scnFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            scnCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: scnFailed.length === 0 && scnCreated.length > 0,
            count: scnr.items.length, created: scnCreated, meta: scnr.meta,
            ...(scnFailed.length ? { failed: scnFailed } : {}),
          });
          break;
        }
        case 'sectionpyramid3d': {
          // 2026-11-29 D52：棱锥平行截面（顶点 apex + 底面顶点环 base + 相似比 ratio，
          // 截面点=apex+k(P−apex)，底面环 + 侧棱 + 截面环 + 锥轴/截面中心 + k/S/V 标注，
          // S截=k²S底、V小=k³V、V台=(1−k³)V，底面不共面/顶点落底面/守恒失败整条拒绝）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let spyState = {};
          try { spyState = (a.getState ? a.getState() : {}) || {}; } catch (_) { spyState = {}; }
          const spyr = resolveSectionPyramid3D(cmd, spyState);
          if (!spyr.ok) {
            results.push({ op, ok: false, error: spyr.error });
            break;
          }
          const spyCreated = [];
          const spyFailed = [];
          for (const item of spyr.items) {
            if (known.has(item.id)) { spyFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { spyFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            spyCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: spyFailed.length === 0 && spyCreated.length > 0,
            count: spyr.items.length, created: spyCreated, meta: spyr.meta,
            ...(spyFailed.length ? { failed: spyFailed } : {}),
          });
          break;
        }
        case 'sectionprism3d': {
          // 2026-11-29 D53：棱柱平行截面（底面顶点环 base + 拉伸向量 vector + 比例 ratio，
          // 截面点=Pi+k·vector，底面环 + 顶面环 + 侧棱 + 平行截面环 + 柱轴/截面中心 +
          // k/S/V 标注，S截=S底、V下=kV、V上=(1−k)V，底面不共面/向量落底面/守恒失败整条拒绝）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let sprState = {};
          try { sprState = (a.getState ? a.getState() : {}) || {}; } catch (_) { sprState = {}; }
          const sprr = resolveSectionPrism3D(cmd, sprState);
          if (!sprr.ok) {
            results.push({ op, ok: false, error: sprr.error });
            break;
          }
          const sprCreated = [];
          const sprFailed = [];
          for (const item of sprr.items) {
            if (known.has(item.id)) { sprFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { sprFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            sprCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: sprFailed.length === 0 && sprCreated.length > 0,
            count: sprr.items.length, created: sprCreated, meta: sprr.meta,
            ...(sprFailed.length ? { failed: sprFailed } : {}),
          });
          break;
        }
        case 'sectioncuboid3d': {
          // 2026-11-29 D54：平面截正方体 / 长方体截面（center+size 长方体 +
          // 法向 normal + 有向距离 height 的截平面，求平面与 12 棱交点、排序成
          // 3~6 边凸多边形，S=Newell 面积、L=周长，交点恒在截平面且恒在棱上，
          // 不相交 / 面重合 / 面积双算不一致 / 顶点不在棱上整条拒绝）。
          // getState 仅供 id 避让、缺失/抛错降级为空场景整批不中断；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let scbState = {};
          try { scbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { scbState = {}; }
          const scbr = resolveSectionCuboid3D(cmd, scbState);
          if (!scbr.ok) {
            results.push({ op, ok: false, error: scbr.error });
            break;
          }
          const scbCreated = [];
          const scbFailed = [];
          for (const item of scbr.items) {
            if (known.has(item.id)) { scbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { scbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            scbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: scbFailed.length === 0 && scbCreated.length > 0,
            count: scbr.items.length, created: scbCreated, meta: scbr.meta,
            ...(scbFailed.length ? { failed: scbFailed } : {}),
          });
          break;
        }
        case 'sectionoctahedron3d': {
          // 平面截正八面体截面：center + radius + 截平面（法向 normal +
          // 有向距离 height 或 point），求平面与 12 棱交点、极角排序成 3~6 边
          // 凸多边形，S=Newell 面积并与 shoelace 双算、L=周长；交点恒在截平面
          // 且恒在八面体棱上。getState 仅供 id 避让、缺失/抛错降级为空场景；
          // id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let sooState = {};
          try { sooState = (a.getState ? a.getState() : {}) || {}; } catch (_) { sooState = {}; }
          const soor = resolveSectionOctahedron3D(cmd, sooState);
          if (!soor.ok) {
            results.push({ op, ok: false, error: soor.error });
            break;
          }
          const sooCreated = [];
          const sooFailed = [];
          for (const item of soor.items) {
            if (known.has(item.id)) { sooFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { sooFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            sooCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: sooFailed.length === 0 && sooCreated.length > 0,
            count: soor.items.length, created: sooCreated, meta: soor.meta,
            ...(sooFailed.length ? { failed: sooFailed } : {}),
          });
          break;
        }
        case 'sectiontetrahedron3d': {
          // 平面截正四面体截面：center + radius + 截平面（法向 normal +
          // 有向距离 height 或 point），求平面与 6 棱交点、极角排序成 3~4 边
          // 凸多边形，S=Newell 面积并与 shoelace 双算、L=周长；交点恒在截平面
          // 且恒在四面体棱上。getState 仅供 id 避让、缺失/抛错降级为空场景；
          // id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let sotState = {};
          try { sotState = (a.getState ? a.getState() : {}) || {}; } catch (_) { sotState = {}; }
          const sotr = resolveSectionTetrahedron3D(cmd, sotState);
          if (!sotr.ok) {
            results.push({ op, ok: false, error: sotr.error });
            break;
          }
          const sotCreated = [];
          const sotFailed = [];
          for (const item of sotr.items) {
            if (known.has(item.id)) { sotFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { sotFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            sotCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: sotFailed.length === 0 && sotCreated.length > 0,
            count: sotr.items.length, created: sotCreated, meta: sotr.meta,
            ...(sotFailed.length ? { failed: sotFailed } : {}),
          });
          break;
        }
        case 'sectionicosahedron3d': {
          // 平面截正二十面体截面：center + radius + 截平面（法向 normal +
          // 有向距离 height 或 point），求平面与 30 棱交点、极角排序成 3~12 边
          // 凸多边形，S=Newell 面积并与 shoelace 双算、L=周长；交点恒在截平面
          // 且恒在二十面体棱上。getState 仅供 id 避让、缺失/抛错降级为空场景；
          // id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let soiState = {};
          try { soiState = (a.getState ? a.getState() : {}) || {}; } catch (_) { soiState = {}; }
          const soir = resolveSectionIcosahedron3D(cmd, soiState);
          if (!soir.ok) {
            results.push({ op, ok: false, error: soir.error });
            break;
          }
          const soiCreated = [];
          const soiFailed = [];
          for (const item of soir.items) {
            if (known.has(item.id)) { soiFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { soiFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            soiCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: soiFailed.length === 0 && soiCreated.length > 0,
            count: soir.items.length, created: soiCreated, meta: soir.meta,
            ...(soiFailed.length ? { failed: soiFailed } : {}),
          });
          break;
        }
        case 'sectiondodecahedron3d': {
          // 平面截正十二面体截面：center + radius + 截平面（法向 normal +
          // 有向距离 height 或 point），求平面与 30 棱交点、极角排序成 3~10 边
          // 凸多边形，S=Newell 面积并与 shoelace 双算、L=周长；交点恒在截平面
          // 且恒在十二面体棱上。getState 仅供 id 避让、缺失/抛错降级为空场景；
          // id 冲突分项失败、api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let sodState = {};
          try { sodState = (a.getState ? a.getState() : {}) || {}; } catch (_) { sodState = {}; }
          const sodr = resolveSectionDodecahedron3D(cmd, sodState);
          if (!sodr.ok) {
            results.push({ op, ok: false, error: sodr.error });
            break;
          }
          const sodCreated = [];
          const sodFailed = [];
          for (const item of sodr.items) {
            if (known.has(item.id)) { sodFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { sodFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            sodCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: sodFailed.length === 0 && sodCreated.length > 0,
            count: sodr.items.length, created: sodCreated, meta: sodr.meta,
            ...(sodFailed.length ? { failed: sodFailed } : {}),
          });
          break;
        }
        case 'sectionplatonic3d': {
          // 五种柏拉图立体截面对照表：统一截平面（normal + height 或 point）+ 外接球半径 radius，
          // 复用五个既有 sectionXXXGeometry 纯函数求各截口，沿 X 轴并排画并标 n/S/S-R²/L/a/V。
          // getState 仅供 id 避让、缺失/抛错降级为空场景；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let splState = {};
          try { splState = (a.getState ? a.getState() : {}) || {}; } catch (_) { splState = {}; }
          const splr = resolvePlatonicSection3D(cmd, splState);
          if (!splr.ok) {
            results.push({ op, ok: false, error: splr.error });
            break;
          }
          const splCreated = [];
          const splFailed = [];
          for (const item of splr.items) {
            if (known.has(item.id)) { splFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { splFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            splCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: splFailed.length === 0 && splCreated.length > 0,
            count: splr.items.length, created: splCreated, meta: splr.meta,
            ...(splFailed.length ? { failed: splFailed } : {}),
          });
          break;
        }
        case 'greatcircle3d': {
          // 球面两点大圆与球面最短距离：球心 center + 半径 radius + 球面两点 a/b，
          // 求球心角 θ、d=Rθ、弦长，画三正交大圆 + slerp 劣弧 + 弦 + 半径 + 读数。
          // getState 仅供 id 避让、缺失/抛错降级为空场景；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let gcState = {};
          try { gcState = (a.getState ? a.getState() : {}) || {}; } catch (_) { gcState = {}; }
          const gcr = resolveGreatcircle3D(cmd, gcState);
          if (!gcr.ok) {
            results.push({ op, ok: false, error: gcr.error });
            break;
          }
          const gcCreated = [];
          const gcFailed = [];
          for (const item of gcr.items) {
            if (known.has(item.id)) { gcFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { gcFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            gcCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: gcFailed.length === 0 && gcCreated.length > 0,
            count: gcr.items.length, created: gcCreated, meta: gcr.meta,
            ...(gcFailed.length ? { failed: gcFailed } : {}),
          });
          break;
        }
        case 'sphericaltriangle3d': {
          // 球面三角形与球面盈余：球心 center + 半径 radius + 球面三点 a/b/c，
          // 画三条大圆劣弧围成的封闭球面三角形 + 弦 + 半径 + 内角/盈余/面积/周长读数。
          // getState 仅供 id 避让、缺失/抛错降级为空场景；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let stState = {};
          try { stState = (a.getState ? a.getState() : {}) || {}; } catch (_) { stState = {}; }
          const str = resolveSphericalTriangle3D(cmd, stState);
          if (!str.ok) {
            results.push({ op, ok: false, error: str.error });
            break;
          }
          const stCreated = [];
          const stFailed = [];
          for (const item of str.items) {
            if (known.has(item.id)) { stFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { stFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            stCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: stFailed.length === 0 && stCreated.length > 0,
            count: str.items.length, created: stCreated, meta: str.meta,
            ...(stFailed.length ? { failed: stFailed } : {}),
          });
          break;
        }
        case 'planeplane3d': {
          // 两平面交线与夹角：planeA / planeB 各以 points（三点不共线）或 center+axis 定面，
          // 画两平面面片 + 唯一交线 + 两法向 + 夹角圆弧 + 交点 P₀ / 夹角 θ 读数。
          // getState 仅供 id 避让、缺失/抛错降级为空场景；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let ppState = {};
          try { ppState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ppState = {}; }
          const ppr = resolvePlaneplane3D(cmd, ppState);
          if (!ppr.ok) {
            results.push({ op, ok: false, error: ppr.error });
            break;
          }
          const ppCreated = [];
          const ppFailed = [];
          for (const item of ppr.items) {
            if (known.has(item.id)) { ppFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ppFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ppCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ppFailed.length === 0 && ppCreated.length > 0,
            count: ppr.items.length, created: ppCreated, meta: ppr.meta,
            ...(ppFailed.length ? { failed: ppFailed } : {}),
          });
          break;
        }
        case 'threeview3d': {
          // 空间几何体三视图正交投影：原立体线框 + 主视图/俯视图/左视图三个正交投影
          // + 可选投射线 + 视图名标注；长对正/高平齐/宽相等守恒由纯函数层原子校验。
          // getState 仅供 id 避让、缺失/抛错降级为空场景；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let tvState = {};
          try { tvState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tvState = {}; }
          const tvr = resolveThreeview3D(cmd, tvState);
          if (!tvr.ok) {
            results.push({ op, ok: false, error: tvr.error });
            break;
          }
          const tvCreated = [];
          const tvFailed = [];
          for (const item of tvr.items) {
            if (known.has(item.id)) { tvFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tvFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tvCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tvFailed.length === 0 && tvCreated.length > 0,
            count: tvr.items.length, created: tvCreated, meta: tvr.meta,
            ...(tvFailed.length ? { failed: tvFailed } : {}),
          });
          break;
        }
        case 'bisectorplane3d': {
          // 二面角平分面：两个原平面面片 + 两个互相垂直的平分面片 + 交线 + 法向 +
          // 交线上一点 P₀ + 夹角读数；垂直/等角/共线/等距守恒由纯函数层原子校验。
          // getState 仅供 id 避让、缺失/抛错降级为空场景；id 冲突分项失败、
          // api.add 返回 null/false 分项回报；2D 命令仍由 default 拒绝。
          let bpState = {};
          try { bpState = (a.getState ? a.getState() : {}) || {}; } catch (_) { bpState = {}; }
          const bpr = resolveBisectorPlane3D(cmd, bpState);
          if (!bpr.ok) {
            results.push({ op, ok: false, error: bpr.error });
            break;
          }
          const bpCreated = [];
          const bpFailed = [];
          for (const item of bpr.items) {
            if (known.has(item.id)) { bpFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { bpFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            bpCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: bpFailed.length === 0 && bpCreated.length > 0,
            count: bpr.items.length, created: bpCreated, meta: bpr.meta,
            ...(bpFailed.length ? { failed: bpFailed } : {}),
          });
          break;
        }
        case 'deguatetrahedron3d': {
          // 三直角四面体：六条棱 + 三个直角标记 + 斜面高 + 可选外接球 +
          // 顶点/垂足小球 + 面积/体积/空间勾股读数；de Gua 等式、高、外接球与
          // 垂足共面守恒由纯函数层原子校验。其余同历史分支：getState 降级、
          // id 冲突分项失败、api.add 返回 null/false 分项回报、2D 命令 default 拒绝。
          let dgState = {};
          try { dgState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dgState = {}; }
          const dgr = resolveDeguaTetrahedron3D(cmd, dgState);
          if (!dgr.ok) {
            results.push({ op, ok: false, error: dgr.error });
            break;
          }
          const dgCreated = [];
          const dgFailed = [];
          for (const item of dgr.items) {
            if (known.has(item.id)) { dgFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dgFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dgCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dgFailed.length === 0 && dgCreated.length > 0,
            count: dgr.items.length, created: dgCreated, meta: dgr.meta,
            ...(dgFailed.length ? { failed: dgFailed } : {}),
          });
          break;
        }
        case 'threeperp3d': {
          // 三垂线定理：平面示意 + 垂线 PO + 射影 OA + 斜线 PA + 平面内直线 l +
          // 三处直角标记 + P/O/A 顶点 + 定理恒等式读数；三垂线恒等式、平面内、
          // 勾股与定理前提垂直由纯函数层原子校验。其余同历史分支：getState 降级、
          // id 冲突分项失败、api.add 返回 null/false 分项回报、2D 命令 default 拒绝。
          let tpState = {};
          try { tpState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tpState = {}; }
          const tpr = resolveThreeperp3D(cmd, tpState);
          if (!tpr.ok) {
            results.push({ op, ok: false, error: tpr.error });
            break;
          }
          const tpCreated = [];
          const tpFailed = [];
          for (const item of tpr.items) {
            if (known.has(item.id)) { tpFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tpFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tpCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tpFailed.length === 0 && tpCreated.length > 0,
            count: tpr.items.length, created: tpCreated, meta: tpr.meta,
            ...(tpFailed.length ? { failed: tpFailed } : {}),
          });
          break;
        }
        case 'tetrahedronvolume3d': {
          // 任意四面体体积：六条棱 + 四顶点 + 顶点名/体积/混合积读数 + 可选四面面积；
          // 混合积双算、置换变号与四面 Sᵢhᵢ=3V 守恒由纯函数层原子校验。其余同历史分支：
          // getState 降级、id 冲突分项失败、api.add 返回 null/false 分项回报、2D 命令 default 拒绝。
          let tvState = {};
          try { tvState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tvState = {}; }
          const tvr = resolveTetrahedronVolume3D(cmd, tvState);
          if (!tvr.ok) {
            results.push({ op, ok: false, error: tvr.error });
            break;
          }
          const tvCreated = [];
          const tvFailed = [];
          for (const item of tvr.items) {
            if (known.has(item.id)) { tvFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tvFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tvCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tvFailed.length === 0 && tvCreated.length > 0,
            count: tvr.items.length, created: tvCreated, meta: tvr.meta,
            ...(tvFailed.length ? { failed: tvFailed } : {}),
          });
          break;
        }
        case 'tetrahedronortho3d': {
          // 正四面体对棱垂直：六棱 + 三组对棱中点连线（公垂线段）+ 顶点/中点/重心小球
          // + 直角标记 + 顶点名与读数；六棱等长、对棱点积=0、连线⊥两棱、|w|=a/√2、
          // 三连线互相垂直且共重心由纯函数层原子校验。其余同历史分支：
          // getState 降级、id 冲突分项失败、api.add 返回 null/false 分项回报、2D 命令 default 拒绝。
          let toState = {};
          try { toState = (a.getState ? a.getState() : {}) || {}; } catch (_) { toState = {}; }
          const tor = resolveTetrahedronOrtho3D(cmd, toState);
          if (!tor.ok) {
            results.push({ op, ok: false, error: tor.error });
            break;
          }
          const toCreated = [];
          const toFailed = [];
          for (const item of tor.items) {
            if (known.has(item.id)) { toFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { toFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            toCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: toFailed.length === 0 && toCreated.length > 0,
            count: tor.items.length, created: toCreated, meta: tor.meta,
            ...(toFailed.length ? { failed: toFailed } : {}),
          });
          break;
        }
        case 'cubeballs3d': {
          // 正方体三球切接：12 棱 + 三球各三正交大圆 + 顶点/棱中点/面心/球心小球
          // + 三条半径指示线 + R/ρ/r 读数；顶点/棱中点/面心到球心距离、切点垂直棱面、
          // R²=ρ²+r²、R:ρ:r=√3:√2:1、r<ρ<R 由纯函数层原子校验。其余同历史分支：
          // getState 降级、id 冲突分项失败、api.add 返回 null/false 分项回报、2D 命令 default 拒绝。
          let cbState = {};
          try { cbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cbState = {}; }
          const cb = resolveCubeballs3D(cmd, cbState);
          if (!cb.ok) {
            results.push({ op, ok: false, error: cb.error });
            break;
          }
          const cbCreated = [];
          const cbFailed = [];
          for (const item of cb.items) {
            if (known.has(item.id)) { cbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { cbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            cbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: cbFailed.length === 0 && cbCreated.length > 0,
            count: cb.items.length, created: cbCreated, meta: cb.meta,
            ...(cbFailed.length ? { failed: cbFailed } : {}),
          });
          break;
        }
        case 'medialtetrahedron3d': {
          // 四面体中点截面：原四面体 6 棱 + 中点八面体 12 棱 + 四顶点/六中点小球
          // + 可选四角四面体 + A/B/C/D 与体积读数；四点不共面、四角各 V/8、八面体 V/2、
          // 四分割守恒、中点棱减半由纯函数层原子校验。其余同历史分支：getState 降级、
          // id 冲突分项失败、api.add 返回 null/false 分项回报、2D 命令 default 拒绝。
          let mtState = {};
          try { mtState = (a.getState ? a.getState() : {}) || {}; } catch (_) { mtState = {}; }
          const mt = resolveMedialTetrahedron3D(cmd, mtState);
          if (!mt.ok) {
            results.push({ op, ok: false, error: mt.error });
            break;
          }
          const mtCreated = [];
          const mtFailed = [];
          for (const item of mt.items) {
            if (known.has(item.id)) { mtFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { mtFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            mtCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: mtFailed.length === 0 && mtCreated.length > 0,
            count: mt.items.length, created: mtCreated, meta: mt.meta,
            ...(mtFailed.length ? { failed: mtFailed } : {}),
          });
          break;
        }
        case 'tetraballs3d': {
          // 正四面体三球切接：6 棱 + 三球各三正交大圆 + 顶点/棱中点/面心/球心小球
          // + 三条半径指示线 + R/ρ/r 读数；六棱等长、顶点/棱中点/面心到球心距离、
          // 切点垂直棱面、R=3r、ρ=√3·r、ρ²=R·r、h=4r、V=S·r/3 由纯函数层原子校验。
          // 其余同历史分支：getState 降级、id 冲突分项失败、api.add 返回 null/false
          // 分项回报、2D 命令 default 拒绝。
          let tbState = {};
          try { tbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tbState = {}; }
          const tb = resolveTetraballs3D(cmd, tbState);
          if (!tb.ok) {
            results.push({ op, ok: false, error: tb.error });
            break;
          }
          const tbCreated = [];
          const tbFailed = [];
          for (const item of tb.items) {
            if (known.has(item.id)) { tbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tbFailed.length === 0 && tbCreated.length > 0,
            count: tb.items.length, created: tbCreated, meta: tb.meta,
            ...(tbFailed.length ? { failed: tbFailed } : {}),
          });
          break;
        }
        case 'octaballs3d': {
          // 正八面体三球切接：12 棱 + 三球各三正交大圆 + 顶点/棱中点/面心/球心小球
          // + 三条半径指示线 + R/ρ/r 读数；十二棱等长、顶点/棱中点/面心到球心距离、
          // 切点垂直棱面、对面心反向、R²:ρ²:r²=6:3:2、1/r²=1/R²+1/ρ²、
          // 体对角线=2R、V=√2a³/3=S·r/3 由纯函数层原子校验。
          // 其余同历史分支：getState 降级、id 冲突分项失败、api.add 返回 null/false
          // 分项回报、2D 命令 default 拒绝。
          let obState = {};
          try { obState = (a.getState ? a.getState() : {}) || {}; } catch (_) { obState = {}; }
          const ob = resolveOctaballs3D(cmd, obState);
          if (!ob.ok) {
            results.push({ op, ok: false, error: ob.error });
            break;
          }
          const obCreated = [];
          const obFailed = [];
          for (const item of ob.items) {
            if (known.has(item.id)) { obFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { obFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            obCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: obFailed.length === 0 && obCreated.length > 0,
            count: ob.items.length, created: obCreated, meta: ob.meta,
            ...(obFailed.length ? { failed: obFailed } : {}),
          });
          break;
        }
        case 'exsphere3d': {
          // 四面体内切球/旁切球：6 棱 + 内切球/4 旁切球各三正交大圆
          // + 内心/旁心小球 + 半径指示线 + r/rᵢ/V/S 读数；
          // 四面距离、内外侧定向、V=S·r/3=(S−2Sᵢ)·rᵢ/3 体积分解、
          // 面积加权重心重建、rᵢ>r>0 与正四面体 rᵢ=2r 由纯函数层原子校验。
          // 其余同历史分支：getState 降级、id 冲突分项失败、api.add 返回 null/false
          // 分项回报、2D 命令 default 拒绝。
          let esState = {};
          try { esState = (a.getState ? a.getState() : {}) || {}; } catch (_) { esState = {}; }
          const es = resolveExsphere3D(cmd, esState);
          if (!es.ok) {
            results.push({ op, ok: false, error: es.error });
            break;
          }
          const esCreated = [];
          const esFailed = [];
          for (const item of es.items) {
            if (known.has(item.id)) { esFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { esFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            esCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: esFailed.length === 0 && esCreated.length > 0,
            count: es.items.length, created: esCreated, meta: es.meta,
            ...(esFailed.length ? { failed: esFailed } : {}),
          });
          break;
        }
        case 'prismatoid3d': {
          // 拟柱体体积公式：上下底/侧棱/中截面/高线/三环顶点/读数；
          // 上下底平行、分块 Simpson 求和、棱柱棱锥棱台经典公式一致、
          // ratio 面积相似比由纯函数层原子校验。其余同历史分支。
          let pzState = {};
          try { pzState = (a.getState ? a.getState() : {}) || {}; } catch (_) { pzState = {}; }
          const pz = resolvePrismatoid3D(cmd, pzState);
          if (!pz.ok) {
            results.push({ op, ok: false, error: pz.error });
            break;
          }
          const pzCreated = [];
          const pzFailed = [];
          for (const item of pz.items) {
            if (known.has(item.id)) { pzFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { pzFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            pzCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: pzFailed.length === 0 && pzCreated.length > 0,
            count: pz.items.length, created: pzCreated, meta: pz.meta,
            ...(pzFailed.length ? { failed: pzFailed } : {}),
          });
          break;
        }
        case 'icoballs3d': {
          // 正二十面体三球切接：30 棱、三球各三正交大圆、12 顶点/30 棱中点/20 面心、
          // 三条半径线与 R/ρ/r 读数；三球同心与 R²+3r²=4ρ²、拓扑 5 棱 5 面由纯函数层原子校验。
          let ibState = {};
          try { ibState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ibState = {}; }
          const ib = resolveIcoballs3D(cmd, ibState);
          if (!ib.ok) {
            results.push({ op, ok: false, error: ib.error });
            break;
          }
          const ibCreated = [];
          const ibFailed = [];
          for (const item of ib.items) {
            if (known.has(item.id)) { ibFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ibFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ibCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ibFailed.length === 0 && ibCreated.length > 0,
            count: ib.items.length, created: ibCreated, meta: ib.meta,
            ...(ibFailed.length ? { failed: ibFailed } : {}),
          });
          break;
        }
        case 'dodecaballs3d': {
          // 正十二面体三球切接：30 棱、三球各三正交大圆、20 顶点/30 棱中点/12 面心、
          // 三条半径线与 R/ρ/r 读数；三球同心与 R²+15r²=12ρ²、拓扑 3 棱 3 面由纯函数层原子校验。
          let dbState = {};
          try { dbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dbState = {}; }
          const db = resolveDodecaballs3D(cmd, dbState);
          if (!db.ok) {
            results.push({ op, ok: false, error: db.error });
            break;
          }
          const dbCreated = [];
          const dbFailed = [];
          for (const item of db.items) {
            if (known.has(item.id)) { dbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dbFailed.length === 0 && dbCreated.length > 0,
            count: db.items.length, created: dbCreated, meta: db.meta,
            ...(dbFailed.length ? { failed: dbFailed } : {}),
          });
          break;
        }
        case 'dualpolyhedron3d': {
          // 柏拉图立体对偶嵌套：原棱+对偶棱+原顶点/对偶顶点/对偶面心小球+径向对应线+读数；
          // 对偶棱⊥原棱、对偶面心=原顶点方向、拓扑 V↔F 互换由纯函数层原子校验。
          let d3State = {};
          try { d3State = (a.getState ? a.getState() : {}) || {}; } catch (_) { d3State = {}; }
          const d3 = resolveDualpolyhedron3D(cmd, d3State);
          if (!d3.ok) {
            results.push({ op, ok: false, error: d3.error });
            break;
          }
          const d3Created = [];
          const d3Failed = [];
          for (const item of d3.items) {
            if (known.has(item.id)) { d3Failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { d3Failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            d3Created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: d3Failed.length === 0 && d3Created.length > 0,
            count: d3.items.length, created: d3Created, meta: d3.meta,
            ...(d3Failed.length ? { failed: d3Failed } : {}),
          });
          break;
        }
        case 'surfacepath3d': {
          // 长方体表面最短路径（蚂蚁爬行/展开图）：长方体 12 棱、可选顶点/端点球、
          // 最短折线 A→F→B、折点球、三候选折线与读数；三展开取最小、
          // |A−F|+|F−B|=展开直线长、勾股与折点在棱由纯函数层原子校验。
          let spState = {};
          try { spState = (a.getState ? a.getState() : {}) || {}; } catch (_) { spState = {}; }
          const sp = resolveSurfacePath3D(cmd, spState);
          if (!sp.ok) {
            results.push({ op, ok: false, error: sp.error });
            break;
          }
          const spCreated = [];
          const spFailed = [];
          for (const item of sp.items) {
            if (known.has(item.id)) { spFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { spFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            spCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: spFailed.length === 0 && spCreated.length > 0,
            count: sp.items.length, created: spCreated, meta: sp.meta,
            ...(spFailed.length ? { failed: spFailed } : {}),
          });
          break;
        }
        case 'cylunfold3d': {
          // 圆柱侧面展开 / 蚂蚁绕柱最短路径（测地线）：圆柱线框、最短螺旋测地线、
          // 展开矩形示意、端点球与读数；展开宽 2πr、L=√((rΔθ)²+Δh²) 按缠绕 k 取最小，
          // 展开直线=柱面螺旋弧长、勾股、端点在柱面、侧面路≥穿内部弦长由纯函数层原子校验。
          let cuState = {};
          try { cuState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cuState = {}; }
          const cu = resolveCylunfold3D(cmd, cuState);
          if (!cu.ok) {
            results.push({ op, ok: false, error: cu.error });
            break;
          }
          const cuCreated = [];
          const cuFailed = [];
          for (const item of cu.items) {
            if (known.has(item.id)) { cuFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { cuFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            cuCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: cuFailed.length === 0 && cuCreated.length > 0,
            count: cu.items.length, created: cuCreated, meta: cu.meta,
            ...(cuFailed.length ? { failed: cuFailed } : {}),
          });
          break;
        }
        case 'coneunfold3d': {
          // 圆锥侧面展开 / 蚂蚁绕锥最短路径（测地线）：锥体线框、最短锥面测地线、
          // 展开扇形示意、端点球与读数；母线 L=√(r²+h²)、扇形张角 Φ=2πr/L、
          // L_k=√(s_A²+s_B²−2·s_A·s_B·cos(φ_B+kΦ−φ_A)) 按缠绕 k 取最小，
          // 展开直线=锥面测地线三维弧长、母线勾股、扇形弧长=周长、余弦定理、
          // 端点在锥面、侧面路≥穿内部弦长由纯函数层原子校验。
          let cnState = {};
          try { cnState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cnState = {}; }
          const cn = resolveConeunfold3D(cmd, cnState);
          if (!cn.ok) {
            results.push({ op, ok: false, error: cn.error });
            break;
          }
          const cnCreated = [];
          const cnFailed = [];
          for (const item of cn.items) {
            if (known.has(item.id)) { cnFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { cnFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            cnCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: cnFailed.length === 0 && cnCreated.length > 0,
            count: cn.items.length, created: cnCreated, meta: cn.meta,
            ...(cnFailed.length ? { failed: cnFailed } : {}),
          });
          break;
        }
        case 'inscribedtetra3d': {
          // 正方体内接正四面体（相间顶点 / 星状八面体）：正方体 12 棱、所选四面体 6 棱、
          // 顶点球、可选外接/内切球大圆、顶点标注与读数；棱长 s=a√2、外接球 R=√3a/2、
          // 内切球 r=R/3、体积 V=a³/3、4 角四面体各 a³/6，混合积体积、六棱等长、
          // 面对角线、顶点等距、重心=中心、V+4·角=a³、欧拉 2 由纯函数层原子校验。
          let itState = {};
          try { itState = (a.getState ? a.getState() : {}) || {}; } catch (_) { itState = {}; }
          const it = resolveInscribedtetra3D(cmd, itState);
          if (!it.ok) {
            results.push({ op, ok: false, error: it.error });
            break;
          }
          const itCreated = [];
          const itFailed = [];
          for (const item of it.items) {
            if (known.has(item.id)) { itFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { itFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            itCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: itFailed.length === 0 && itCreated.length > 0,
            count: it.items.length, created: itCreated, meta: it.meta,
            ...(itFailed.length ? { failed: itFailed } : {}),
          });
          break;
        }
        case 'varignon3d': {
          // 空间四边形瓦里尼翁平行四边形：空间四边形 4 边、中点平行四边形 4 边、
          // 两条对角线、可选两条中点对角线、顶点/中点小球、标注与读数；
          // EF=AC/2、FG=BD/2、对边平行等长、两中点对角线互相平分于重心、
          // 周长=|AC|+|BD|、面积=|AC×BD|/4、四中点共面、四点严格不共面由纯函数层原子校验。
          let vrState = {};
          try { vrState = (a.getState ? a.getState() : {}) || {}; } catch (_) { vrState = {}; }
          const vr = resolveVarignon3D(cmd, vrState);
          if (!vr.ok) {
            results.push({ op, ok: false, error: vr.error });
            break;
          }
          const vrCreated = [];
          const vrFailed = [];
          for (const item of vr.items) {
            if (known.has(item.id)) { vrFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { vrFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            vrCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: vrFailed.length === 0 && vrCreated.length > 0,
            count: vr.items.length, created: vrCreated, meta: vr.meta,
            ...(vrFailed.length ? { failed: vrFailed } : {}),
          });
          break;
        }
        case 'frustunfold3d': {
          // 圆台侧面展开最短路径：台体线框 + 最短测地线（展开直线细分映射回台面）+ 环扇形展开
          // 示意 + 端点球 + 读数；母线勾股、相似比 ρ·ratio=径向、环扇形弧长守恒、每绕行余弦定理、
          // |Δφ|≤π、展开直线不穿进上底孔 minρ≥ρ_top、展开直线=台面测地线弧长、侧面路≥穿内部弦长
          // 均由纯函数层原子校验。
          let fuState = {};
          try { fuState = (a.getState ? a.getState() : {}) || {}; } catch (_) { fuState = {}; }
          const fu = resolveFrustunfold3D(cmd, fuState);
          if (!fu.ok) {
            results.push({ op, ok: false, error: fu.error });
            break;
          }
          const fuCreated = [];
          const fuFailed = [];
          for (const item of fu.items) {
            if (known.has(item.id)) { fuFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { fuFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            fuCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: fuFailed.length === 0 && fuCreated.length > 0,
            count: fu.items.length, created: fuCreated, meta: fu.meta,
            ...(fuFailed.length ? { failed: fuFailed } : {}),
          });
          break;
        }
        case 'disphenoid3d': {
          // 等腰四面体 / 等面四面体：四面体 6 棱、三组对棱高亮、外接球/内切球大圆、
          // 顶点/中心小球、标注与读数；三组对棱相等、四面全等、外心=重心、R=√(x²+y²+z²)、
          // V=8xyz/3、r=3V/S、欧拉 2、R≥3r 均由纯函数层原子校验。
          let dpState = {};
          try { dpState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dpState = {}; }
          const dp = resolveDisphenoid3D(cmd, dpState);
          if (!dp.ok) {
            results.push({ op, ok: false, error: dp.error });
            break;
          }
          const dpCreated = [];
          const dpFailed = [];
          for (const item of dp.items) {
            if (known.has(item.id)) { dpFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dpFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dpCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dpFailed.length === 0 && dpCreated.length > 0,
            count: dp.items.length, created: dpCreated, meta: dp.meta,
            ...(dpFailed.length ? { failed: dpFailed } : {}),
          });
          break;
        }
        case 'platonicdihedral3d': {
          // 正多面体二面角对照表：所有棱 + 面心/顶点球 + 代表棱两侧面法向箭头与二面角圆弧 +
          // 标注读数；V−E+F=2、顶点共外接球、棱等长、逐棱 cosθ=−(n₁·n₂) 相等且=理论值
          // 均由纯函数层原子校验。
          let pdhState = {};
          try { pdhState = (a.getState ? a.getState() : {}) || {}; } catch (_) { pdhState = {}; }
          const pdh = resolvePlatonicdihedral3D(cmd, pdhState);
          if (!pdh.ok) {
            results.push({ op, ok: false, error: pdh.error });
            break;
          }
          const pdhCreated = [];
          const pdhFailed = [];
          for (const item of pdh.items) {
            if (known.has(item.id)) { pdhFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { pdhFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            pdhCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: pdhFailed.length === 0 && pdhCreated.length > 0,
            count: pdh.items.length, created: pdhCreated, meta: pdh.meta,
            ...(pdhFailed.length ? { failed: pdhFailed } : {}),
          });
          break;
        }
        case 'apollonius3d': {
          // 空间阿波罗尼斯球：球面三正交大圆线框 + A—B 轴 + 球心半径 + 内外分点 +
          // 赤道采样点 + 标注读数；球心在 AB 线上、球心分比=k²、内外分点定比=k、
          // 球面采样轨迹恒等式均由纯函数层原子校验。
          let apoState = {};
          try { apoState = (a.getState ? a.getState() : {}) || {}; } catch (_) { apoState = {}; }
          const apo = resolveApollonius3D(cmd, apoState);
          if (!apo.ok) {
            results.push({ op, ok: false, error: apo.error });
            break;
          }
          const apoCreated = [];
          const apoFailed = [];
          for (const item of apo.items) {
            if (known.has(item.id)) { apoFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { apoFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            apoCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: apoFailed.length === 0 && apoCreated.length > 0,
            count: apo.items.length, created: apoCreated, meta: apo.meta,
            ...(apoFailed.length ? { failed: apoFailed } : {}),
          });
          break;
        }
        case 'zunheng3d': {
          // 祖暅原理球体积推导：半球线框 + 外切圆柱挖倒立圆锥对照体 + 等高截面圆 +
          // 轴 + 顶点与读数；截面积逐层恒等、勾股、体积恒等、数值积分、整球公式
          // 均由纯函数层原子校验。mode=both 画两者对照、single 只画其一。
          let zhState = {};
          try { zhState = (a.getState ? a.getState() : {}) || {}; } catch (_) { zhState = {}; }
          const zh = resolveZuheng3D(cmd, zhState);
          if (!zh.ok) {
            results.push({ op, ok: false, error: zh.error });
            break;
          }
          const zhCreated = [];
          const zhFailed = [];
          for (const item of zh.items) {
            if (known.has(item.id)) { zhFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { zhFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            zhCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: zhFailed.length === 0 && zhCreated.length > 0,
            count: zh.items.length, created: zhCreated, meta: zh.meta,
            ...(zhFailed.length ? { failed: zhFailed } : {}),
          });
          break;
        }
        case 'zuhengzone3d': {
          // 祖暅原理球缺/球台体积推导：球带线框 + 圆柱挖圆锥台对照体 + 等高截面圆 +
          // 轴 + 顶点与读数；截面积逐层恒等、勾股、半径线性、体积恒等、数值积分、
          // 球缺体积差均由纯函数层原子校验。mode=both 画两者对照、zone/comparison 只画其一。
          let zzState = {};
          try { zzState = (a.getState ? a.getState() : {}) || {}; } catch (_) { zzState = {}; }
          const zz = resolveZuhengzone3D(cmd, zzState);
          if (!zz.ok) {
            results.push({ op, ok: false, error: zz.error });
            break;
          }
          const zzCreated = [];
          const zzFailed = [];
          for (const item of zz.items) {
            if (known.has(item.id)) { zzFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { zzFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            zzCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: zzFailed.length === 0 && zzCreated.length > 0,
            count: zz.items.length, created: zzCreated, meta: zz.meta,
            ...(zzFailed.length ? { failed: zzFailed } : {}),
          });
          break;
        }
        case 'zuhengwedge3d': {
          // 祖暅原理球楔体积推导：球楔线框 + 扇形柱挖双圆锥扇形对照体 + 截面扇形 +
          // 轴 + 顶点与读数；截面积逐层恒等、勾股、半径线性、体积恒等、数值积分、
          // 占全球比例均由纯函数层原子校验。mode=both 画两者对照、wedge/comparison 只画其一。
          let zwState = {};
          try { zwState = (a.getState ? a.getState() : {}) || {}; } catch (_) { zwState = {}; }
          const zw = resolveZuhengwedge3D(cmd, zwState);
          if (!zw.ok) {
            results.push({ op, ok: false, error: zw.error });
            break;
          }
          const zwCreated = [];
          const zwFailed = [];
          for (const item of zw.items) {
            if (known.has(item.id)) { zwFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { zwFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            zwCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: zwFailed.length === 0 && zwCreated.length > 0,
            count: zw.items.length, created: zwCreated, meta: zw.meta,
            ...(zwFailed.length ? { failed: zwFailed } : {}),
          });
          break;
        }
        case 'zuhengsector3d': {
          // 祖暅原理球扇形体积推导：球扇形线框（圆锥段+球冠段）+ 分段祖暅对照体
          // （圆锥 + 圆柱挖圆锥台）+ 等高截面 + 轴 + 标注与读数；截面对照、勾股、
          // 锥段线性、四路体积互校均由纯函数层原子校验。mode=both 画两者对照。
          let zsState = {};
          try { zsState = (a.getState ? a.getState() : {}) || {}; } catch (_) { zsState = {}; }
          const zs = resolveZuhengsector3D(cmd, zsState);
          if (!zs.ok) {
            results.push({ op, ok: false, error: zs.error });
            break;
          }
          const zsCreated = [];
          const zsFailed = [];
          for (const item of zs.items) {
            if (known.has(item.id)) { zsFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { zsFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            zsCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: zsFailed.length === 0 && zsCreated.length > 0,
            count: zs.items.length, created: zsCreated, meta: zs.meta,
            ...(zsFailed.length ? { failed: zsFailed } : {}),
          });
          break;
        }
        case 'archimedes3d': {
          // 阿基米德球体积定理（墓碑定理 2:3:1）：球线框 + 外切圆柱 + 共顶点双圆锥
          // + 等高截面圆 + 极轴 + 标注与体积/比值读数；截面对照、勾股、锥半径线性、
          // 体积恒等、Simpson 积分、2:3:1 比值均由纯函数层原子校验。mode=both 画两者。
          let arState = {};
          try { arState = (a.getState ? a.getState() : {}) || {}; } catch (_) { arState = {}; }
          const ar = resolveArchimedes3D(cmd, arState);
          if (!ar.ok) {
            results.push({ op, ok: false, error: ar.error });
            break;
          }
          const arCreated = [];
          const arFailed = [];
          for (const item of ar.items) {
            if (known.has(item.id)) { arFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { arFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            arCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: arFailed.length === 0 && arCreated.length > 0,
            count: ar.items.length, created: arCreated, meta: ar.meta,
            ...(arFailed.length ? { failed: arFailed } : {}),
          });
          break;
        }
        case 'paraboloid3d': {
          // 阿基米德旋转抛物体体积定理：正置抛物体 + 外接圆柱 + 倒置抛物体 + 内接圆锥
          // + 等高截面圆 + 极轴 + 标注与体积/比值读数；抛物线母线、截面对照、锥半径线性、
          // 体积恒等、3/2 锥比、Simpson 积分均由纯函数层原子校验。mode=both 画全部。
          let pbState = {};
          try { pbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { pbState = {}; }
          const pb = resolveParaboloid3D(cmd, pbState);
          if (!pb.ok) {
            results.push({ op, ok: false, error: pb.error });
            break;
          }
          const pbCreated = [];
          const pbFailed = [];
          for (const item of pb.items) {
            if (known.has(item.id)) { pbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { pbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            pbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: pbFailed.length === 0 && pbCreated.length > 0,
            count: pb.items.length, created: pbCreated, meta: pb.meta,
            ...(pbFailed.length ? { failed: pbFailed } : {}),
          });
          break;
        }
        case 'pappus3d': {
          // 帕普斯质心旋转体体积定理：母圆 + 形心与路程圆 + 圆环体线框 + 切片环
          // + 旋转轴 + 标注与体积/表面积读数；形心路程、面积/弧长、V=A·Lc、S=s·Lc、
          // V/S=r/2、Simpson 积分均由纯函数层原子校验。mode=both 画全部。
          let ppState = {};
          try { ppState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ppState = {}; }
          const pp = resolvePappus3D(cmd, ppState);
          if (!pp.ok) {
            results.push({ op, ok: false, error: pp.error });
            break;
          }
          const ppCreated = [];
          const ppFailed = [];
          for (const item of pp.items) {
            if (known.has(item.id)) { ppFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ppFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ppCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ppFailed.length === 0 && ppCreated.length > 0,
            count: pp.items.length, created: ppCreated, meta: pp.meta,
            ...(ppFailed.length ? { failed: ppFailed } : {}),
          });
          break;
        }
        case 'steinmetz3d': {
          // 牟合方盖体积定理：两圆柱赤道大圆 + 方盖双椭圆交线 + 内切球线框
          // + 方形/圆形截面 + 极轴 + 标注与体积比值读数；勾股、逐层截面积 4:π
          // 恒定、V盖=16r³/3、V球=(π/4)V盖、V盖/V立=2/3、Simpson 积分均由纯函数层原子校验。
          let stzState = {};
          try { stzState = (a.getState ? a.getState() : {}) || {}; } catch (_) { stzState = {}; }
          const stz = resolveSteinmetz3D(cmd, stzState);
          if (!stz.ok) {
            results.push({ op, ok: false, error: stz.error });
            break;
          }
          const stzCreated = [];
          const stzFailed = [];
          for (const item of stz.items) {
            if (known.has(item.id)) { stzFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { stzFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            stzCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: stzFailed.length === 0 && stzCreated.length > 0,
            count: stz.items.length, created: stzCreated, meta: stz.meta,
            ...(stzFailed.length ? { failed: stzFailed } : {}),
          });
          break;
        }
        case 'tricylinder3d': {
          // 三圆柱公共体体积定理（牟合方盖推广）：三条正交圆柱赤道大圆 + 六条两两交线
          // + 分段截面轮廓 + 牟合方盖方形截面 + 六极点 + 标注与体积比值读数；勾股、
          // 截面积分段解析式与 shoelace 互校、极心 A(0)=πr²、分界连续、V=8(2−√2)r³、
          // 与牟合方盖/外接立方体比值、Simpson 积分均由纯函数层原子校验。
          let tcState = {};
          try { tcState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tcState = {}; }
          const tc = resolveTricylinder3D(cmd, tcState);
          if (!tc.ok) {
            results.push({ op, ok: false, error: tc.error });
            break;
          }
          const tcCreated = [];
          const tcFailed = [];
          for (const item of tc.items) {
            if (known.has(item.id)) { tcFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tcFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tcCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tcFailed.length === 0 && tcCreated.length > 0,
            count: tc.items.length, created: tcCreated, meta: tc.meta,
            ...(tcFailed.length ? { failed: tcFailed } : {}),
          });
          break;
        }
        case 'spherezone3d': {
          // 球带面积定理（阿基米德 zone theorem）：球大圆 + 上下边界圆 + 球带经线
          // + 采样纬圈 + 同高外接圆柱对照 + 面积读数；面积元 2πρ·R/ρ 恒为 2πR、
          // S=2πRh 只与带高有关、与外接圆柱侧面积相等、全球 S=4πR²、Simpson 积分
          // 与换轴/平移不变性均由纯函数层原子校验。
          let szState = {};
          try { szState = (a.getState ? a.getState() : {}) || {}; } catch (_) { szState = {}; }
          const sz = resolveSpherezone3D(cmd, szState);
          if (!sz.ok) {
            results.push({ op, ok: false, error: sz.error });
            break;
          }
          const szCreated = [];
          const szFailed = [];
          for (const item of sz.items) {
            if (known.has(item.id)) { szFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { szFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            szCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: szFailed.length === 0 && szCreated.length > 0,
            count: sz.items.length, created: szCreated, meta: sz.meta,
            ...(szFailed.length ? { failed: szFailed } : {}),
          });
          break;
        }
        case 'dandelin3d': {
          // 丹德林双球定理（圆锥截椭圆的焦点来源）：圆锥母线 + 两内切球 + 切圆
          // + 椭圆交线 + 两焦点 + 读数；焦点恒等式 PF₁+PF₂=2a、切线长 |PTᵢ|=|PFᵢ|、
          // e=c/a=cosβ/cosα、b²=a²−c²、焦点在平面/切圆在锥面与换轴平移不变性
          // 均由纯函数层原子校验。
          let dlState = {};
          try { dlState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dlState = {}; }
          const dl = resolveDandelin3D(cmd, dlState);
          if (!dl.ok) {
            results.push({ op, ok: false, error: dl.error });
            break;
          }
          const dlCreated = [];
          const dlFailed = [];
          for (const item of dl.items) {
            if (known.has(item.id)) { dlFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dlFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dlCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dlFailed.length === 0 && dlCreated.length > 0,
            count: dl.items.length, created: dlCreated, meta: dl.meta,
            ...(dlFailed.length ? { failed: dlFailed } : {}),
          });
          break;
        }
        case 'dandelinhyper3d': {
          // 丹德林双球定理·双曲线分支（圆锥截双曲线的焦点来源）：双圆锥母线 + 两内切球
          // + 切圆 + 双曲线两分支 + 两焦点 + 读数；焦点差 |PF₁−PF₂|=2a、切线长 |PTᵢ|=|PFᵢ|、
          // e=c/a=cosβ/cosα>1、c²=a²+b²、焦点在平面/切圆在锥面与换轴平移不变性
          // 均由纯函数层原子校验。
          let dhyState = {};
          try { dhyState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dhyState = {}; }
          const dhy = resolveDandelinHyper3D(cmd, dhyState);
          if (!dhy.ok) {
            results.push({ op, ok: false, error: dhy.error });
            break;
          }
          const dhyCreated = [];
          const dhyFailed = [];
          for (const item of dhy.items) {
            if (known.has(item.id)) { dhyFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dhyFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dhyCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dhyFailed.length === 0 && dhyCreated.length > 0,
            count: dhy.items.length, created: dhyCreated, meta: dhy.meta,
            ...(dhyFailed.length ? { failed: dhyFailed } : {}),
          });
          break;
        }
        case 'dandelinpara3d': {
          // 丹德林单球定理·抛物线（圆锥截抛物线的焦点来源）：单叶圆锥母线 + 单内切球
          // + 切圆 + 抛物线 + 焦点/准线 + 读数；焦点—准线等距 |PF|=dist(P,准线)、
          // 切线长 |PF|=√(|PC|²−ρ²)、e=1、顶点焦点距=p、焦点/准线在平面与换轴平移不变性
          // 均由纯函数层原子校验。
          let dpaState = {};
          try { dpaState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dpaState = {}; }
          const dpa = resolveDandelinPara3D(cmd, dpaState);
          if (!dpa.ok) {
            results.push({ op, ok: false, error: dpa.error });
            break;
          }
          const dpaCreated = [];
          const dpaFailed = [];
          for (const item of dpa.items) {
            if (known.has(item.id)) { dpaFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dpaFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dpaCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dpaFailed.length === 0 && dpaCreated.length > 0,
            count: dpa.items.length, created: dpaCreated, meta: dpa.meta,
            ...(dpaFailed.length ? { failed: dpaFailed } : {}),
          });
          break;
        }
        case 'viviani3d': {
          // 维维亚尼曲线（球与偏心圆柱交线 / Viviani's window）：球面经纬网 + 偏心圆柱
          // + 8 字形交线 + xz 投影抛物线 + 特征点/读数；双重归属、投影、对称与窗口面积
          // S=2R²(π−2)（Simpson 积分）均由纯函数层原子校验。
          let vivState = {};
          try { vivState = (a.getState ? a.getState() : {}) || {}; } catch (_) { vivState = {}; }
          const viv = resolveViviani3D(cmd, vivState);
          if (!viv.ok) {
            results.push({ op, ok: false, error: viv.error });
            break;
          }
          const vivCreated = [];
          const vivFailed = [];
          for (const item of viv.items) {
            if (known.has(item.id)) { vivFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { vivFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            vivCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: vivFailed.length === 0 && vivCreated.length > 0,
            count: viv.items.length, created: vivCreated, meta: viv.meta,
            ...(vivFailed.length ? { failed: vivFailed } : {}),
          });
          break;
        }
        case 'loxodrome3d': {
          // 球面斜航线（恒向线 / 等角航线）：球面经纬网 + 斜航线 + 起终点经线 +
          // 三处恒角 α 示范区 + 大圆最短路对照 + 墨卡托展开直线 + 特征点/读数；
          // 恒角、墨卡托直线性、弧长积分与大圆下界均由纯函数层原子校验。
          let loxState = {};
          try { loxState = (a.getState ? a.getState() : {}) || {}; } catch (_) { loxState = {}; }
          const lox = resolveLoxodrome3D(cmd, loxState);
          if (!lox.ok) {
            results.push({ op, ok: false, error: lox.error });
            break;
          }
          const loxCreated = [];
          const loxFailed = [];
          for (const item of lox.items) {
            if (known.has(item.id)) { loxFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { loxFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            loxCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: loxFailed.length === 0 && loxCreated.length > 0,
            count: lox.items.length, created: loxCreated, meta: lox.meta,
            ...(loxFailed.length ? { failed: loxFailed } : {}),
          });
          break;
        }
        case 'conicdirectrix3d': {
          // 圆锥曲线第二定义（焦点—准线—离心率 e=PF/d）：焦点/第二焦点 + 准线 +
          // 曲线本体 + 主轴/次轴 + 通径 + 顶点 + 三态对照 + 轴/标注/读数；
          // 第二定义、极坐标式与解析几何量关系均由纯函数层原子校验。
          let conState = {};
          try { conState = (a.getState ? a.getState() : {}) || {}; } catch (_) { conState = {}; }
          const con = resolveConicDirectrix3D(cmd, conState);
          if (!con.ok) {
            results.push({ op, ok: false, error: con.error });
            break;
          }
          const conCreated = [];
          const conFailed = [];
          for (const item of con.items) {
            if (known.has(item.id)) { conFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { conFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            conCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: conFailed.length === 0 && conCreated.length > 0,
            count: con.items.length, created: conCreated, meta: con.meta,
            ...(conFailed.length ? { failed: conFailed } : {}),
          });
          break;
        }
        case 'torusknot3d': {
          // 环面纽结 T(p,q)：环面线框 + 管心圆 + 纽结本体 + 对称轴 + 正交标架 +
          // 特征点/标注/读数；环面归属、T·n=0、弧长积分与闭合均由纯函数层原子校验。
          let tkState = {};
          try { tkState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tkState = {}; }
          const tk = resolveTorusKnot3D(cmd, tkState);
          if (!tk.ok) {
            results.push({ op, ok: false, error: tk.error });
            break;
          }
          const tkCreated = [];
          const tkFailed = [];
          for (const item of tk.items) {
            if (known.has(item.id)) { tkFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tkFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tkCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tkFailed.length === 0 && tkCreated.length > 0,
            count: tk.items.length, created: tkCreated, meta: tk.meta,
            ...(tkFailed.length ? { failed: tkFailed } : {}),
          });
          break;
        }
        case 'helicoid3d': {
          // 正螺旋面：正交参数网曲面 + 高亮直母线 + 边界螺旋线 + 中心轴 +
          // 正交活动标架 + 特征点/标注/读数；极小性 H=0、负高斯曲率、直母线、
          // 螺距与面积守恒均由纯函数层原子校验。
          let hlState = {};
          try { hlState = (a.getState ? a.getState() : {}) || {}; } catch (_) { hlState = {}; }
          const hl = resolveHelicoid3D(cmd, hlState);
          if (!hl.ok) {
            results.push({ op, ok: false, error: hl.error });
            break;
          }
          const hlCreated = [];
          const hlFailed = [];
          for (const item of hl.items) {
            if (known.has(item.id)) { hlFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { hlFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            hlCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: hlFailed.length === 0 && hlCreated.length > 0,
            count: hl.items.length, created: hlCreated, meta: hl.meta,
            ...(hlFailed.length ? { failed: hlFailed } : {}),
          });
          break;
        }
        case 'catenoid3d': {
          // 悬链面：正交参数网曲面 + 高亮纬圆（含喉圆） + 上下边界圆 + 中心轴 +
          // 正交活动标架 + 特征点/标注/读数；极小性 H=0、负高斯曲率、与正螺旋面
          // 局部等距、旋转面归属与面积守恒均由纯函数层原子校验。
          let cnState = {};
          try { cnState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cnState = {}; }
          const cn = resolveCatenoid3D(cmd, cnState);
          if (!cn.ok) {
            results.push({ op, ok: false, error: cn.error });
            break;
          }
          const cnCreated = [];
          const cnFailed = [];
          for (const item of cn.items) {
            if (known.has(item.id)) { cnFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { cnFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            cnCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: cnFailed.length === 0 && cnCreated.length > 0,
            count: cn.items.length, created: cnCreated, meta: cn.meta,
            ...(cnFailed.length ? { failed: cnFailed } : {}),
          });
          break;
        }
        case 'mobius3d': {
          // 莫比乌斯带：正交参数网曲面 + 5 条高亮直母线 + 单条闭合边界 + 中线圆与中心轴 +
          // 正交活动标架 + 特征点/标注/读数；单侧性、单边界、直母线、负高斯曲率、
          // 面积与边界长守恒均由纯函数层原子校验。
          let mbState = {};
          try { mbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { mbState = {}; }
          const mb = resolveMobius3D(cmd, mbState);
          if (!mb.ok) {
            results.push({ op, ok: false, error: mb.error });
            break;
          }
          const mbCreated = [];
          const mbFailed = [];
          for (const item of mb.items) {
            if (known.has(item.id)) { mbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { mbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            mbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: mbFailed.length === 0 && mbCreated.length > 0,
            count: mb.items.length, created: mbCreated, meta: mb.meta,
            ...(mbFailed.length ? { failed: mbFailed } : {}),
          });
          break;
        }
        case 'hyperboloid3d': {
          // 单叶双曲面：正交参数网曲面 + 双族直母线 + 喉圆/上下边界圆/渐近锥 +
          // 中心轴 + 正交活动标架 + 特征点/标注/读数；隐式方程、双族直母线、
          // 负高斯曲率与面积守恒均由纯函数层原子校验。
          let hyState = {};
          try { hyState = (a.getState ? a.getState() : {}) || {}; } catch (_) { hyState = {}; }
          const hy = resolveHyperboloid3D(cmd, hyState);
          if (!hy.ok) {
            results.push({ op, ok: false, error: hy.error });
            break;
          }
          const hyCreated = [];
          const hyFailed = [];
          for (const item of hy.items) {
            if (known.has(item.id)) { hyFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { hyFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            hyCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: hyFailed.length === 0 && hyCreated.length > 0,
            count: hy.items.length, created: hyCreated, meta: hy.meta,
            ...(hyFailed.length ? { failed: hyFailed } : {}),
          });
          break;
        }
        case 'hyperbolicparaboloid3d': {
          // 双曲抛物面/马鞍面：渐近参数网曲面 + 双族直母线 + 四条边界直母线 +
          // 中心轴 + 正交活动标架 + 特征点/标注/读数；隐式方程、渐近网 e=g=0、
          // 负高斯曲率、鞍点主曲率与面积守恒均由纯函数层原子校验。
          let sdState = {};
          try { sdState = (a.getState ? a.getState() : {}) || {}; } catch (_) { sdState = {}; }
          const sd = resolveSaddle3D(cmd, sdState);
          if (!sd.ok) {
            results.push({ op, ok: false, error: sd.error });
            break;
          }
          const sdCreated = [];
          const sdFailed = [];
          for (const item of sd.items) {
            if (known.has(item.id)) { sdFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { sdFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            sdCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: sdFailed.length === 0 && sdCreated.length > 0,
            count: sd.items.length, created: sdCreated, meta: sd.meta,
            ...(sdFailed.length ? { failed: sdFailed } : {}),
          });
          break;
        }
        case 'enneper3d': {
          // 恩内佩尔极小曲面：圆盘等温参数网 + 两族 45° 渐近弦 + 边界圆与主截线 +
          // 中心轴 + 正交活动标架 + 特征点/标注/读数；H≡0、K=−4/Q⁴、Weingarten
          // 共形、渐近方向与面积/总曲率守恒均由纯函数层原子校验。
          let epState = {};
          try { epState = (a.getState ? a.getState() : {}) || {}; } catch (_) { epState = {}; }
          const ep = resolveEnneper3D(cmd, epState);
          if (!ep.ok) {
            results.push({ op, ok: false, error: ep.error });
            break;
          }
          const epCreated = [];
          const epFailed = [];
          for (const item of ep.items) {
            if (known.has(item.id)) { epFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { epFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            epCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: epFailed.length === 0 && epCreated.length > 0,
            count: ep.items.length, created: epCreated, meta: ep.meta,
            ...(epFailed.length ? { failed: epFailed } : {}),
          });
          break;
        }
        case 'pseudosphere3d': {
          // 伪球面/曳物线旋转面：正交经线与纬圆网 + 两族 45° 螺旋渐近线 +
          // 上下截断边缘圆与母曳物线切线 + 中心轴 + 正交活动标架 + 特征点/标注/读数；
          // K≡−1/a²、非极小 H、切线长恒 a、面积/总曲率/经线弧长闭式均由纯函数层原子校验。
          let psState = {};
          try { psState = (a.getState ? a.getState() : {}) || {}; } catch (_) { psState = {}; }
          const ps = resolvePseudosphere3D(cmd, psState);
          if (!ps.ok) {
            results.push({ op, ok: false, error: ps.error });
            break;
          }
          const psCreated = [];
          const psFailed = [];
          for (const item of ps.items) {
            if (known.has(item.id)) { psFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { psFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            psCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: psFailed.length === 0 && psCreated.length > 0,
            count: ps.items.length, created: psCreated, meta: ps.meta,
            ...(psFailed.length ? { failed: psFailed } : {}),
          });
          break;
        }
        case 'twohyperboloid3d': {
          // 双叶双曲面/旋转凸面正曲率：正交经线与纬圆网 + 共渐近锥与锥面母线 +
          // 上下边界圆与顶点 + 中心轴与 O + 正交活动标架 + 特征点/标注/读数；
          // K=c²/W²>0、H<0、顶点主曲率半径 a²/c、面积闭式均由纯函数层原子校验。
          let thState = {};
          try { thState = (a.getState ? a.getState() : {}) || {}; } catch (_) { thState = {}; }
          const th = resolveTwohyperboloid3D(cmd, thState);
          if (!th.ok) {
            results.push({ op, ok: false, error: th.error });
            break;
          }
          const thCreated = [];
          const thFailed = [];
          for (const item of th.items) {
            if (known.has(item.id)) { thFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { thFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            thCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: thFailed.length === 0 && thCreated.length > 0,
            count: th.items.length, created: thCreated, meta: th.meta,
            ...(thFailed.length ? { failed: thFailed } : {}),
          });
          break;
        }
        case 'dini3d': {
          // Dini 螺旋伪球面/常负曲率螺旋面：参数网 + 两族渐近方向线 + 四条边界 +
          // 螺旋轴与螺距示意 + 正交化活动标架 + 特征点/标注/读数；K≡−1/(a²+b²)、
          // 螺旋群等距、渐近方向与面积/总曲率闭式均由纯函数层原子校验。
          let dnState = {};
          try { dnState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dnState = {}; }
          const dn = resolveDini3D(cmd, dnState);
          if (!dn.ok) {
            results.push({ op, ok: false, error: dn.error });
            break;
          }
          const dnCreated = [];
          const dnFailed = [];
          for (const item of dn.items) {
            if (known.has(item.id)) { dnFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dnFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dnCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dnFailed.length === 0 && dnCreated.length > 0,
            count: dn.items.length, created: dnCreated, meta: dn.meta,
            ...(dnFailed.length ? { failed: dnFailed } : {}),
          });
          break;
        }
        case 'kleinbottle3d': {
          // 克莱因瓶/不可定向闭曲面：单次覆盖参数网 + 高亮 8 字截面 + 闭合 v 线对 +
          // 自交双重点圆 + 中心轴 + 正交化活动标架 + 不可定向反法向示意 + 特征点/标注/读数；
          // 8 字截面、不可定向粘合、自交圆、χ=0 总曲率归零均由纯函数层原子校验。
          let kbState = {};
          try { kbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { kbState = {}; }
          const kb = resolveKleinBottle3D(cmd, kbState);
          if (!kb.ok) {
            results.push({ op, ok: false, error: kb.error });
            break;
          }
          const kbCreated = [];
          const kbFailed = [];
          for (const item of kb.items) {
            if (known.has(item.id)) { kbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { kbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            kbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: kbFailed.length === 0 && kbCreated.length > 0,
            count: kb.items.length, created: kbCreated, meta: kb.meta,
            ...(kbFailed.length ? { failed: kbFailed } : {}),
          });
          break;
        }
        case 'scherk3d': {
          // Scherk 第一曲面（双周期极小曲面）：基本胞腔参数网 + 中央十字与曲面内直线族 +
          // 两族渐近线 + 渐近平面边界示意线 + 正交化活动标架 + 特征点/标注/读数；
          // 度量/法向/差分曲率/极小 H≡0/隐式图面/双周期/渐近闭式/直线族/总曲率 −2π 均由纯函数层原子校验。
          let skState = {};
          try { skState = (a.getState ? a.getState() : {}) || {}; } catch (_) { skState = {}; }
          const sk = resolveScherk3D(cmd, skState);
          if (!sk.ok) {
            results.push({ op, ok: false, error: sk.error });
            break;
          }
          const skCreated = [];
          const skFailed = [];
          for (const item of sk.items) {
            if (known.has(item.id)) { skFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { skFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            skCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: skFailed.length === 0 && skCreated.length > 0,
            count: sk.items.length, created: skCreated, meta: sk.meta,
            ...(skFailed.length ? { failed: skFailed } : {}),
          });
          break;
        }
        case 'scherk2nd3d': {
          // Scherk 第二曲面（极小曲面）：ρ 截断圆盘参数网 + 两条正交坐标轴直线 +
          // 两族渐近线 RK4 积分 + z 向周期/反射示意线 + 正交化活动标架 + 特征点/标注/读数；
          // 度量/法向/差分曲率/极小 H≡0/隐式 sin(z/a)=sinh(x/a)sinh(y/a)/z 周期反射/
          // 三向对称/渐近法曲率为 0/正交直线/总曲率 −2π 均由纯函数层原子校验。
          let s2State = {};
          try { s2State = (a.getState ? a.getState() : {}) || {}; } catch (_) { s2State = {}; }
          const s2 = resolveScherk2nd3D(cmd, s2State);
          if (!s2.ok) {
            results.push({ op, ok: false, error: s2.error });
            break;
          }
          const s2Created = [];
          const s2Failed = [];
          for (const item of s2.items) {
            if (known.has(item.id)) { s2Failed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { s2Failed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            s2Created.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: s2Failed.length === 0 && s2Created.length > 0,
            count: s2.items.length, created: s2Created, meta: s2.meta,
            ...(s2Failed.length ? { failed: s2Failed } : {}),
          });
          break;
        }
        case 'cleliacurve3d': {
          // 克利利亚曲线（球面螺旋 / 空间闭曲线）：球面闭曲线 + 参考球面经纬网 +
          // 赤道大圆与本初经线 + 极轴/半径 + Frenet 活动标架 + 特征点/标注/读数；
          // 球面归属、闭合、纬度-经度线性、解析导数/速度/Frenet 标架与中心差分、
          // 曲率/挠率闭式、Meusnier κ(N·er)=−1/R、κ≥1/R、椭圆积分弧长与
          // Fenchel 总曲率均由纯函数层原子校验。
          let clState = {};
          try { clState = (a.getState ? a.getState() : {}) || {}; } catch (_) { clState = {}; }
          const cl = resolveClelia3D(cmd, clState);
          if (!cl.ok) {
            results.push({ op, ok: false, error: cl.error });
            break;
          }
          const clCreated = [];
          const clFailed = [];
          for (const item of cl.items) {
            if (known.has(item.id)) { clFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { clFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            clCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: clFailed.length === 0 && clCreated.length > 0,
            count: cl.items.length, created: clCreated, meta: cl.meta,
            ...(clFailed.length ? { failed: clFailed } : {}),
          });
          break;
        }
        case 'conjugateenneper3d': {
          // 共轭恩内佩尔曲面 / Weierstrass 伴随族：圆盘等温参数网 + 两族正交渐近弦 +
          // 边界与主截线 + 中心轴 + 共享高斯映射单位球 + 正交活动标架 + 特征点与读数；
          // 局部等距、θ 无关的高斯映射、中心差分 II 与 H≡0/K=−4/Q⁴、渐近方向、
          // 旋转对称、面积与总曲率闭式均由纯函数层原子校验。
          let ceState = {};
          try { ceState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ceState = {}; }
          const ce = resolveConjugateEnneper3D(cmd, ceState);
          if (!ce.ok) {
            results.push({ op, ok: false, error: ce.error });
            break;
          }
          const ceCreated = [];
          const ceFailed = [];
          for (const item of ce.items) {
            if (known.has(item.id)) { ceFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ceFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ceCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ceFailed.length === 0 && ceCreated.length > 0,
            count: ce.items.length, created: ceCreated, meta: ce.meta,
            ...(ceFailed.length ? { failed: ceFailed } : {}),
          });
          break;
        }
        case 'boysurface3d': {
          // Boy 曲面 / Bryant–Kusner 参数化：共形极坐标网 + 边界 Möbius 闭曲线 +
          // 三重点原像圆 ρ=r 与三重轴/主射线 + 唯一三重点 O 与轴端 S + 活动标架 + 特征点与读数；
          // 对合/RP² 归属、三重旋转对称、三重点原像、共形与无 pinch、面积/Gauss–Bonnet 2π/
          // Willmore 12π 均由纯函数层原子校验。
          let byState = {};
          try { byState = (a.getState ? a.getState() : {}) || {}; } catch (_) { byState = {}; }
          const by = resolveBoySurface3D(cmd, byState);
          if (!by.ok) {
            results.push({ op, ok: false, error: by.error });
            break;
          }
          const byCreated = [];
          const byFailed = [];
          for (const item of by.items) {
            if (known.has(item.id)) { byFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { byFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            byCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: byFailed.length === 0 && byCreated.length > 0,
            count: by.items.length, created: byCreated, meta: by.meta,
            ...(byFailed.length ? { failed: byFailed } : {}),
          });
          break;
        }
        case 'crosscap3d': {
          // 交叉帽 / RP² 四次浸入：球面参数网 + 唯一自交线段 O→T + 赤道单位圆 +
          // 过 z 轴椭圆截口族 + 两处 pinch 点 + 活动标架 + 特征点与读数；
          // 对映不变、隐式四次、pinch 秩退化、自交双参数、椭圆归属与面积收敛均原子校验。
          let ccState = {};
          try { ccState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ccState = {}; }
          const cc = resolveCrossCap3D(cmd, ccState);
          if (!cc.ok) {
            results.push({ op, ok: false, error: cc.error });
            break;
          }
          const ccCreated = [];
          const ccFailed = [];
          for (const item of cc.items) {
            if (known.has(item.id)) { ccFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ccFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ccCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ccFailed.length === 0 && ccCreated.length > 0,
            count: cc.items.length, created: ccCreated, meta: cc.meta,
            ...(ccFailed.length ? { failed: ccFailed } : {}),
          });
          break;
        }
        case 'torusgeodesic3d': {
          // 环面测地线（Clairaut 守恒 ρ²u′=c、测地曲率 κ_g≡0）：环面参数网 +
          // 测地线 q 周期闭合折线 + Clairaut 参考纬线与管心圆 + 对称轴 +
          // 正交活动标架 T/N/B + 特征点与读数；单位速度、Clairaut、环面隐式、
          // 测地曲率、积分/RK4 一致性与闭合残差均由纯函数层原子校验。
          let tgState = {};
          try { tgState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tgState = {}; }
          const tg = resolveTorusGeodesic3D(cmd, tgState);
          if (!tg.ok) {
            results.push({ op, ok: false, error: tg.error });
            break;
          }
          const tgCreated = [];
          const tgFailed = [];
          for (const item of tg.items) {
            if (known.has(item.id)) { tgFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tgFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tgCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tgFailed.length === 0 && tgCreated.length > 0,
            count: tg.items.length, created: tgCreated, meta: tg.meta,
            ...(tgFailed.length ? { failed: tgFailed } : {}),
          });
          break;
        }
        case 'torusgeodesiclink3d': {
          // 环面测地线链环（非互质 d=gcd(p,q)≥2 条穿越型闭合测地线分支）：
          // 环面参数网 + d 条测地线链环折线 + Clairaut 参考纬线与管心圆 +
          // 对称轴 + 正交活动标架 + 特征点与读数；单位速度、Clairaut、环面隐式、
          // 测地曲率、闭合残差、两两最小间距、环绕数 |Lk|=p′q′ 与分支等长均由纯函数层原子校验。
          let tglState = {};
          try { tglState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tglState = {}; }
          const tgl = resolveTorusGeodesicLink3D(cmd, tglState);
          if (!tgl.ok) {
            results.push({ op, ok: false, error: tgl.error });
            break;
          }
          const tglCreated = [];
          const tglFailed = [];
          for (const item of tgl.items) {
            if (known.has(item.id)) { tglFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tglFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tglCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tglFailed.length === 0 && tglCreated.length > 0,
            count: tgl.items.length, created: tglCreated, meta: tgl.meta,
            ...(tglFailed.length ? { failed: tglFailed } : {}),
          });
          break;
        }
        case 'whitneyumbrella3d': {
          // 惠特尼伞（RP² 浸入奇点局部规范形）：参数网 + 自交半直线 + z=c 横截双直线族 +
          // 对称轴 + 正交活动标架 + 特征点与读数；隐式 a y²=x²z、自交配对、唯一 pinch
          // 秩退化、中心差分 K/H、截面归属与面积收敛均由纯函数层原子校验。
          let wuState = {};
          try { wuState = (a.getState ? a.getState() : {}) || {}; } catch (_) { wuState = {}; }
          const wu = resolveWhitneyUmbrella3D(cmd, wuState);
          if (!wu.ok) {
            results.push({ op, ok: false, error: wu.error });
            break;
          }
          const wuCreated = [];
          const wuFailed = [];
          for (const item of wu.items) {
            if (known.has(item.id)) { wuFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { wuFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            wuCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: wuFailed.length === 0 && wuCreated.length > 0,
            count: wu.items.length, created: wuCreated, meta: wu.meta,
            ...(wuFailed.length ? { failed: wuFailed } : {}),
          });
          break;
        }
        case 'unduloid3d': {
          // Delaunay 波节面（椭圆滚动焦点轨迹旋转面）：参数网 + 突出母线 + 颈/腹/拐点圆 +
          // 旋转轴 + 正交活动标架 + 特征点与读数；H≡1/(2a)、CMC 首积分、解析/差分曲率、
          // 周期与椭圆周长恒等、面积与体积收敛均由纯函数层原子校验。
          let unState = {};
          try { unState = (a.getState ? a.getState() : {}) || {}; } catch (_) { unState = {}; }
          const un = resolveUnduloid3D(cmd, unState);
          if (!un.ok) {
            results.push({ op, ok: false, error: un.error });
            break;
          }
          const unCreated = [];
          const unFailed = [];
          for (const item of un.items) {
            if (known.has(item.id)) { unFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { unFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            unCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: unFailed.length === 0 && unCreated.length > 0,
            count: un.items.length, created: unCreated, meta: un.meta,
            ...(unFailed.length ? { failed: unFailed } : {}),
          });
          break;
        }
        case 'nodoid3d': {
          // Delaunay 悬节面（双曲滚动焦点轨迹旋转面）：参数网 + 突出母线 + 颈/腹/拐点圆与自交环 +
          // 旋转轴 + 正交活动标架 + 特征点与读数；H≡1/(2a)、CMC 首积分、E≡a²、解析/差分曲率、
          // 周期半周期对称、相邻周期自交环、面积与有向体积收敛均由纯函数层原子校验。
          let ndState = {};
          try { ndState = (a.getState ? a.getState() : {}) || {}; } catch (_) { ndState = {}; }
          const nd = resolveNodoid3D(cmd, ndState);
          if (!nd.ok) {
            results.push({ op, ok: false, error: nd.error });
            break;
          }
          const ndCreated = [];
          const ndFailed = [];
          for (const item of nd.items) {
            if (known.has(item.id)) { ndFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { ndFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            ndCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: ndFailed.length === 0 && ndCreated.length > 0,
            count: nd.items.length, created: ndCreated, meta: nd.meta,
            ...(ndFailed.length ? { failed: ndFailed } : {}),
          });
          break;
        }
        case 'bour3d': {
          // Bour 极小曲面 k=2（Weierstrass f=1, g=w²）：等温参数网 + 6 条渐近直线射线 +
          // 局部坐标轴 + 正交活动标架 + 高斯映射法向针 + 平点与三重对称轨道特征点及读数；
          // H≡0、K 闭式、高斯映射次数 2、总曲率 −8π、三重对称、中心差分曲率均由纯函数层原子校验。
          let boState = {};
          try { boState = (a.getState ? a.getState() : {}) || {}; } catch (_) { boState = {}; }
          const bo = resolveBour3D(cmd, boState);
          if (!bo.ok) {
            results.push({ op, ok: false, error: bo.error });
            break;
          }
          const boCreated = [];
          const boFailed = [];
          for (const item of bo.items) {
            if (known.has(item.id)) { boFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { boFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            boCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: boFailed.length === 0 && boCreated.length > 0,
            count: bo.items.length, created: boCreated, meta: bo.meta,
            ...(boFailed.length ? { failed: boFailed } : {}),
          });
          break;
        }
        case 'dupincyclide3d': {
          // Dupin 圆纹曲面（环面球面反演）：两族主曲率圆弧 + 四条对称主圆 +
          // 反演球截圆与配对射线 + 局部坐标轴 + 正交活动标架 + 特征点及读数；
          // 保角正交、共圆、四次隐式、反演自反、镜像对称、无脐点与面积守恒由纯函数层原子校验。
          let dcState = {};
          try { dcState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dcState = {}; }
          const dc = resolveDupinCyclide3D(cmd, dcState);
          if (!dc.ok) {
            results.push({ op, ok: false, error: dc.error });
            break;
          }
          const dcCreated = [];
          const dcFailed = [];
          for (const item of dc.items) {
            if (known.has(item.id)) { dcFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dcFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dcCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dcFailed.length === 0 && dcCreated.length > 0,
            count: dc.items.length, created: dcCreated, meta: dc.meta,
            ...(dcFailed.length ? { failed: dcFailed } : {}),
          });
          break;
        }
        case 'pluckerconoid3d': {
          // Plücker 锥面（直纹右锥面 / 三次代数曲面）：横截参数网 + 直母线族（每条 1 条直线）+
          // 中央直母线/扭母线/切触平面方框/二重直线 + 柱面截线 + 局部坐标轴 + 正交活动标架 +
          // 特征点与读数；直纹性、正交网、分布参数、K≤0、隐式、对称与面积由纯函数层原子校验。
          let pcState = {};
          try { pcState = (a.getState ? a.getState() : {}) || {}; } catch (_) { pcState = {}; }
          const pc = resolveConoid3D(cmd, pcState);
          if (!pc.ok) {
            results.push({ op, ok: false, error: pc.error });
            break;
          }
          const pcCreated = [];
          const pcFailed = [];
          for (const item of pc.items) {
            if (known.has(item.id)) { pcFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { pcFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            pcCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: pcFailed.length === 0 && pcCreated.length > 0,
            count: pc.items.length, created: pcCreated, meta: pc.meta,
            ...(pcFailed.length ? { failed: pcFailed } : {}),
          });
          break;
        }
        case 'cayleyruledcubic3d': {
          // Cayley 三次直纹面（射影三次曲面 X₀X₁X₂−X₁³−X₀²X₃=0 的仿射片）：
          // 横截曲线网 + 直母线族（每条 1 条直线）+ 三次抛物准线 + 中央/边界直母线 +
          // 局部坐标轴 + 正交活动标架 + 特征点与读数；
          // 直纹性、三次隐式、梯度-法向一致性、K≤0 与两级面积由纯函数层原子校验。
          let cyState = {};
          try { cyState = (a.getState ? a.getState() : {}) || {}; } catch (_) { cyState = {}; }
          const cy = resolveCayley3D(cmd, cyState);
          if (!cy.ok) {
            results.push({ op, ok: false, error: cy.error });
            break;
          }
          const cyCreated = [];
          const cyFailed = [];
          for (const item of cy.items) {
            if (known.has(item.id)) { cyFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { cyFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            cyCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: cyFailed.length === 0 && cyCreated.length > 0,
            count: cy.items.length, created: cyCreated, meta: cy.meta,
            ...(cyFailed.length ? { failed: cyFailed } : {}),
          });
          break;
        }
        case 'wallisconicaledge3d': {
          // Wallis 锥刃（右直纹锥面）：
          // 横截曲线网 + 水平直母线族（每条 1 条直线）+ 半径 R 圆柱准线 + 4 条扭直母线 +
          // z 轴高度段 + 局部坐标轴 + 正交活动标架 + 特征点与读数；
          // 直纹性、四次隐式、梯度-法向恒等式、K≤0 与两级面积由纯函数层原子校验。
          let waState = {};
          try { waState = (a.getState ? a.getState() : {}) || {}; } catch (_) { waState = {}; }
          const wa = resolveWallis3D(cmd, waState);
          if (!wa.ok) {
            results.push({ op, ok: false, error: wa.error });
            break;
          }
          const waCreated = [];
          const waFailed = [];
          for (const item of wa.items) {
            if (known.has(item.id)) { waFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { waFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            waCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: waFailed.length === 0 && waCreated.length > 0,
            count: wa.items.length, created: waCreated, meta: wa.meta,
            ...(waFailed.length ? { failed: waFailed } : {}),
          });
          break;
        }
        case 'bohemiandome3d': {
          // 波希米亚穹顶（两族圆四次曲面）：
          // 两族圆网 + 4 条主圆 + y=0 自交双曲线 + 4 奇点方框 + 局部坐标轴 +
          // Gram–Schmidt 正交活动标架 + 特征点与读数；
          // 两族圆、四次隐式 ∇F=8yN₀、解析 H/K、四奇点与两级面积由纯函数层原子校验。
          let bmState = {};
          try { bmState = (a.getState ? a.getState() : {}) || {}; } catch (_) { bmState = {}; }
          const bm = resolveBohemian3D(cmd, bmState);
          if (!bm.ok) {
            results.push({ op, ok: false, error: bm.error });
            break;
          }
          const bmCreated = [];
          const bmFailed = [];
          for (const item of bm.items) {
            if (known.has(item.id)) { bmFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { bmFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            bmCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: bmFailed.length === 0 && bmCreated.length > 0,
            count: bm.items.length, created: bmCreated, meta: bm.meta,
            ...(bmFailed.length ? { failed: bmFailed } : {}),
          });
          break;
        }
        case 'monkeysaddle3d': {
          // 猴鞍面（三次 Monge 图、指数 −2 退化鞍点）：
          // 极坐标网 + 3 条过原点直母线/渐近线 + 两层水平截线三瓣 +
          // 局部坐标轴与峰谷竖标尺 + Gram–Schmidt 正交活动标架 + 特征点与读数；
          // 隐式梯度=N₀/r、解析 H/K 与 Monge/差分交叉核对、直母线、对称性与面积闭式由纯函数层原子校验。
          let mkState = {};
          try { mkState = (a.getState ? a.getState() : {}) || {}; } catch (_) { mkState = {}; }
          const mk = resolveMonkeySaddle3D(cmd, mkState);
          if (!mk.ok) {
            results.push({ op, ok: false, error: mk.error });
            break;
          }
          const mkCreated = [];
          const mkFailed = [];
          for (const item of mk.items) {
            if (known.has(item.id)) { mkFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { mkFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            mkCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: mkFailed.length === 0 && mkCreated.length > 0,
            count: mk.items.length, created: mkCreated, meta: mk.meta,
            ...(mkFailed.length ? { failed: mkFailed } : {}),
          });
          break;
        }
        case 'tesseract3d': {
          // 四维超立方体（8-cell）的 3D Schlegel 投影与 4D 双旋转：
          // 标准 Schlegel 内外立方体 + 8 条径向连接棱 + 双旋转投影 +
          // 对偶 16-cell 与 24 面心 + 3D 坐标轴/旋转平面参考像 + 正交活动标架 + 顶点与读数；
          // 组合计数、广义欧拉示性数、双旋转正交保距、径向共点与对偶计数由纯函数层原子校验。
          let tsState = {};
          try { tsState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tsState = {}; }
          const ts = resolveTesseract3D(cmd, tsState);
          if (!ts.ok) {
            results.push({ op, ok: false, error: ts.error });
            break;
          }
          const tsCreated = [];
          const tsFailed = [];
          for (const item of ts.items) {
            if (known.has(item.id)) { tsFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tsFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tsCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tsFailed.length === 0 && tsCreated.length > 0,
            count: ts.items.length, created: tsCreated, meta: ts.meta,
            ...(tsFailed.length ? { failed: tsFailed } : {}),
          });
          break;
        }
        case 'sixteencell3d': {
          // 正十六胞体（16-cell / 4D cross-polytope）的 3D Schlegel 投影与 4D 双旋转：
          // 标准 Schlegel 内外四面体 + 12 条连接棱 + 双旋转投影 +
          // 对偶超立方体 8-cell 与 32 三角面心 + 3D 坐标轴/旋转平面参考像 + 正交活动标架 + 顶点与读数；
          // 组合计数、广义欧拉示性数、超体积、Schlegel 反演比与对偶计数由纯函数层原子校验。
          let scState = {};
          try { scState = (a.getState ? a.getState() : {}) || {}; } catch (_) { scState = {}; }
          const sc = resolveSixteencell3D(cmd, scState);
          if (!sc.ok) {
            results.push({ op, ok: false, error: sc.error });
            break;
          }
          const scCreated = [];
          const scFailed = [];
          for (const item of sc.items) {
            if (known.has(item.id)) { scFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { scFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            scCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: scFailed.length === 0 && scCreated.length > 0,
            count: sc.items.length, created: scCreated, meta: sc.meta,
            ...(scFailed.length ? { failed: scFailed } : {}),
          });
          break;
        }
        case 'twentyfourcell3d': {
          // 正二十四胞体（24-cell / icositetrachoron）的 3D Schlegel 投影与 4D 双旋转：
          // 标准 Schlegel 内外八面体 + 72 条连接棱 + 双旋转投影 +
          // 自对偶 24-cell 与 96 三角面心 + 3D 坐标轴/旋转平面参考像 + 正交活动标架 + 顶点与读数；
          // 组合计数、广义欧拉示性数、超体积、Schlegel 反演比与自对偶计数由纯函数层原子校验。
          let tfState = {};
          try { tfState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tfState = {}; }
          const tf = resolveTwentyfourcell3D(cmd, tfState);
          if (!tf.ok) {
            results.push({ op, ok: false, error: tf.error });
            break;
          }
          const tfCreated = [];
          const tfFailed = [];
          for (const item of tf.items) {
            if (known.has(item.id)) { tfFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tfFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tfCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tfFailed.length === 0 && tfCreated.length > 0,
            count: tf.items.length, created: tfCreated, meta: tf.meta,
            ...(tfFailed.length ? { failed: tfFailed } : {}),
          });
          break;
        }
        case 'sixhundredcell3d': {
          // 正六百胞体（600-cell / hecatonicosachoron）的 3D Schlegel 投影与 4D 双旋转：
          // 标准 Schlegel 外/内正四面体 + 708 条连接棱 + 双旋转投影 +
          // 对偶 120-cell 与 1200 三角面心（按需）+ 3D 坐标轴/旋转平面参考像 + 正交活动标架 + 顶点与读数；
          // 组合计数、双欧拉示性数、超体积、Schlegel 对径反演与对偶计数由纯函数层原子校验。
          let shState = {};
          try { shState = (a.getState ? a.getState() : {}) || {}; } catch (_) { shState = {}; }
          const sh = resolveSixhundredcell3D(cmd, shState);
          if (!sh.ok) {
            results.push({ op, ok: false, error: sh.error });
            break;
          }
          const shCreated = [];
          const shFailed = [];
          for (const item of sh.items) {
            if (known.has(item.id)) { shFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { shFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            shCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: shFailed.length === 0 && shCreated.length > 0,
            count: sh.items.length, created: shCreated, meta: sh.meta,
            ...(shFailed.length ? { failed: shFailed } : {}),
          });
          break;
        }
        case 'onehundredtwentycell3d': {
          // 正一百二十胞体（120-cell / hecatonicosachoron）的 3D Schlegel 投影与 4D 双旋转：
          // 标准 Schlegel 外/内正十二面体各 30 棱 + 1140 条连接棱 + 双旋转投影 +
          // 对偶 600-cell / 720 五边形轮廓 / 五边形面心（按需）+ 3D 坐标轴/旋转平面参考像 +
          // 正交活动标架 + 600 顶点与读数；组合计数、双欧拉示性数、720 五边形与 120 十二面体胞、
          // 超体积、Schlegel 对径反演与对偶计数由纯函数层原子校验。
          let otcState = {};
          try { otcState = (a.getState ? a.getState() : {}) || {}; } catch (_) { otcState = {}; }
          const otc = resolveOnehundredtwentycell3D(cmd, otcState);
          if (!otc.ok) {
            results.push({ op, ok: false, error: otc.error });
            break;
          }
          const otcCreated = [];
          const otcFailed = [];
          for (const item of otc.items) {
            if (known.has(item.id)) { otcFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { otcFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            otcCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: otcFailed.length === 0 && otcCreated.length > 0,
            count: otc.items.length, created: otcCreated, meta: otc.meta,
            ...(otcFailed.length ? { failed: otcFailed } : {}),
          });
          break;
        }
        case 'clebschcubic3d': {
          // Clebsch 对角三次曲面（P⁴ 中 ΣXᵢ=0、ΣXᵢ³=0，S₅ 对称光滑三次曲面）：
          // z 切片 marching squares + Newton 投影的隐式等值线网格 + 12 条仿射实直线
          // （3 条过 O、9 条过 A/B/C 各 3 条）+ 坐标轴与 ABC 平面参考线 + 正交活动标架 +
          // O/A/B/C 与标架基点 + 标注与读数；光滑性、27 条直线（15 实 + 12 复）恒等、
          // S₃ 对称与网格残差由纯函数层原子校验。
          let clState = {};
          try { clState = (a.getState ? a.getState() : {}) || {}; } catch (_) { clState = {}; }
          const cl = resolveClebschCubic3D(cmd, clState);
          if (!cl.ok) {
            results.push({ op, ok: false, error: cl.error });
            break;
          }
          const clCreated = [];
          const clFailed = [];
          for (const item of cl.items) {
            if (known.has(item.id)) { clFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { clFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            clCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: clFailed.length === 0 && clCreated.length > 0,
            count: cl.items.length, created: clCreated, meta: cl.meta,
            ...(clFailed.length ? { failed: clFailed } : {}),
          });
          break;
        }
        case 'hopffibration3d': {
          // Hopf 纤维族（S³_R→S² 的 Hopf 映射纤维经北极立体投影）：
          // 每条纬圈层真圆折线 + 南极过投影极的 z 轴直线 + 基球 S² 经纬线框 +
          // 坐标轴 + 北极圆正交活动标架 + 特征点 + 标注与读数；
          // Hopf 映射守恒、S³ 大圆、复共线、解析圆与全部纤维对链接数 |Lk|=1 由纯函数层原子校验。
          let hfState = {};
          try { hfState = (a.getState ? a.getState() : {}) || {}; } catch (_) { hfState = {}; }
          const hf = resolveHopfFibration3D(cmd, hfState);
          if (!hf.ok) {
            results.push({ op, ok: false, error: hf.error });
            break;
          }
          const hfCreated = [];
          const hfFailed = [];
          for (const item of hf.items) {
            if (known.has(item.id)) { hfFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { hfFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            hfCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: hfFailed.length === 0 && hfCreated.length > 0,
            count: hf.items.length, created: hfCreated, meta: hf.meta,
            ...(hfFailed.length ? { failed: hfFailed } : {}),
          });
          break;
        }
        case 'pentachoron3d': {
          // 正五胞体 5-cell / 4-simplex（外接 4D 半径 a、uᵢ·uⱼ=−a²/4、自对偶）：
          // 外胞正四面体 6 棱 + 4 条径向连接棱 + 4D 双旋转投影 10 棱 +
          // 自对偶 5-cell + 10 面心 + 坐标轴/旋转参考圆 + 活动标架 + 顶点/O₃ + 标注与读数；
          // 组合计数、正交性、超体积、Schlegel 与自对偶不变量均由纯函数层原子校验。
          let pcState = {};
          try { pcState = (a.getState ? a.getState() : {}) || {}; } catch (_) { pcState = {}; }
          const pc = resolvePentachoron3D(cmd, pcState);
          if (!pc.ok) {
            results.push({ op, ok: false, error: pc.error });
            break;
          }
          const pcCreated = [];
          const pcFailed = [];
          for (const item of pc.items) {
            if (known.has(item.id)) { pcFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { pcFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            pcCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: pcFailed.length === 0 && pcCreated.length > 0,
            count: pc.items.length, created: pcCreated, meta: pc.meta,
            ...(pcFailed.length ? { failed: pcFailed } : {}),
          });
          break;
        }
        case 'darbouxcyclide3d': {
          // Darboux 圆纹曲面（四次隐式 F=d(r²+1)²−4(x²+y²−kz²)=0）：
          // S³ 双直纹二次锥面 x₁²+x₂²−k·x₃²=d 截口经北极立体投影，得两族解析圆；
          // k=1 为正交 Dupin 特例，k≠1 为非 Dupin 广义 Darboux；隐式、圆平面、
          // 等半径、S³ 往返、交角闭式、z=0 双圆与最高点闭式均原子校验。
          let dbState = {};
          try { dbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { dbState = {}; }
          const db = resolveDarbouxCyclide3D(cmd, dbState);
          if (!db.ok) {
            results.push({ op, ok: false, error: db.error });
            break;
          }
          const dbCreated = [];
          const dbFailed = [];
          for (const item of db.items) {
            if (known.has(item.id)) { dbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { dbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            dbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: dbFailed.length === 0 && dbCreated.length > 0,
            count: db.items.length, created: dbCreated, meta: db.meta,
            ...(dbFailed.length ? { failed: dbFailed } : {}),
          });
          break;
        }
        case 'kusner3d': {
          // Kusner 二面体对称极小曲面族（p=2..6）：Φ_p(z)=i·V(z)/(z^{2p}+r_p·z^p−1)，
          // 零导 Φ'·Φ'≡0 即共形极小；2p 个平面端渐近平面共点于原点；
          // 反演 T=(0,0,1) 得 Willmore 曲面 𝒲=8πp（p 奇 RP² 商 4πp）。
          // 极点、留数零向量、共形性、二面体对称与反演中心安全距均原子校验。
          let kuState = {};
          try { kuState = (a.getState ? a.getState() : {}) || {}; } catch (_) { kuState = {}; }
          const ku = resolveKusner3D(cmd, kuState);
          if (!ku.ok) {
            results.push({ op, ok: false, error: ku.error });
            break;
          }
          const kuCreated = [];
          const kuFailed = [];
          for (const item of ku.items) {
            if (known.has(item.id)) { kuFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { kuFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            kuCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: kuFailed.length === 0 && kuCreated.length > 0,
            count: ku.items.length, created: kuCreated, meta: ku.meta,
            ...(kuFailed.length ? { failed: kuFailed } : {}),
          });
          break;
        }
        case 'henneberg3d': {
          // Henneberg 极小曲面（不可定向 RP² 去点商）：Φ'·Φ'≡0 ⇒ E=G、F=0、H≡0；
          // K dA=−sech²u du dv；两条正交直母线 y=±x,z=0 与 Neile 半立方抛物线测地线原子校验。
          let hbState = {};
          try { hbState = (a.getState ? a.getState() : {}) || {}; } catch (_) { hbState = {}; }
          const hb = resolveHenneberg3D(cmd, hbState);
          if (!hb.ok) {
            results.push({ op, ok: false, error: hb.error });
            break;
          }
          const hbCreated = [];
          const hbFailed = [];
          for (const item of hb.items) {
            if (known.has(item.id)) { hbFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { hbFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            hbCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: hbFailed.length === 0 && hbCreated.length > 0,
            count: hb.items.length, created: hbCreated, meta: hb.meta,
            ...(hbFailed.length ? { failed: hbFailed } : {}),
          });
          break;
        }
        case 'toruslink3d': {
          // 环面链环 T(p,q)（非互质 d=gcd(p,q) 条分支）：d 条链环折线 + 参考环面线框 +
          // 管心圆 + 对称轴 + 分支起点/环心/管顶 + 分支标注与读数；
          // 环面归属、分支闭合与绕数、解析导数与中心差分 Frenet/曲率/挠率、各支弧长、
          // 两两最小间距与两两环绕数 |Lk|=pq/d² 均由纯函数层原子校验。
          let tlState = {};
          try { tlState = (a.getState ? a.getState() : {}) || {}; } catch (_) { tlState = {}; }
          const tl = resolveTorusLink3D(cmd, tlState);
          if (!tl.ok) {
            results.push({ op, ok: false, error: tl.error });
            break;
          }
          const tlCreated = [];
          const tlFailed = [];
          for (const item of tl.items) {
            if (known.has(item.id)) { tlFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { tlFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            tlCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: tlFailed.length === 0 && tlCreated.length > 0,
            count: tl.items.length, created: tlCreated, meta: tl.meta,
            ...(tlFailed.length ? { failed: tlFailed } : {}),
          });
          break;
        }
        case 'villarceau3d': {
          // 环面 Villarceau 圆（斜截圆）：双切平面截环面所得两条主圆 + 双切平面片 +
          // 参考环面经纬网 + 两族代表圆 + 环面轴/管心圆 + 特征点/标注/读数；
          // 环面归属、双切平面、圆周半径、解析导数与中心差分曲率、双切点法向平行、
          // 两圆交角 2α、两族叶状结构与 2πR 周长均由纯函数层原子校验。
          let vlState = {};
          try { vlState = (a.getState ? a.getState() : {}) || {}; } catch (_) { vlState = {}; }
          const vl = resolveVillarceau3D(cmd, vlState);
          if (!vl.ok) {
            results.push({ op, ok: false, error: vl.error });
            break;
          }
          const vlCreated = [];
          const vlFailed = [];
          for (const item of vl.items) {
            if (known.has(item.id)) { vlFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { vlFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            vlCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: vlFailed.length === 0 && vlCreated.length > 0,
            count: vl.items.length, created: vlCreated, meta: vl.meta,
            ...(vlFailed.length ? { failed: vlFailed } : {}),
          });
          break;
        }
        case 'romansurface3d': {
          // 罗马曲面（Steiner 罗马曲面，RP² 浸入）：单次覆盖参数网 + 高亮截面与 u=π/4 蝶形环 +
          // 3 条二重线 + 6 个 pinch 点（Whitney 伞）+ 原点三重点 + 正交化活动标架 + 特征点/标注/读数；
          // 度量/法向/差分曲率/隐式方程/对径二重覆盖/pinch/二重线/三重点/面积/总曲率 2π 均由纯函数层原子校验。
          let rnState = {};
          try { rnState = (a.getState ? a.getState() : {}) || {}; } catch (_) { rnState = {}; }
          const rn = resolveRomanSurface3D(cmd, rnState);
          if (!rn.ok) {
            results.push({ op, ok: false, error: rn.error });
            break;
          }
          const rnCreated = [];
          const rnFailed = [];
          for (const item of rn.items) {
            if (known.has(item.id)) { rnFailed.push({ id: item.id, error: 'id 已存在' }); continue; }
            const addOk = call('add', item);
            if (addOk === null || addOk === false) { rnFailed.push({ id: item.id, error: '画板新建失败' }); continue; }
            known.add(item.id);
            types.set(item.id, item.type);
            rnCreated.push({ id: item.id, type: item.type });
          }
          results.push({
            op, ok: rnFailed.length === 0 && rnCreated.length > 0,
            count: rn.items.length, created: rnCreated, meta: rn.meta,
            ...(rnFailed.length ? { failed: rnFailed } : {}),
          });
          break;
        }
        default:
          results.push({ op, ok: false, error: `不支持的 3D 命令 ${op || '(空)'}；3D 分支不识别 2D 命令` });
      }
    } catch (e) {
      results.push({ op, ok: false, error: e && e.message ? e.message : String(e) });
    }
  }
  return results;
}


/** Canonical 3D command registry (all 145 ops), the single source of truth. */
export const BOARD3D_ALL_CMDS = Object.freeze([
  'add3d',
  'label3d',
  'update3d',
  'remove3d',
  'clear3d',
  'view3d',
  'reset3d',
  'measure3d',
  'transform3d',
  'duplicate3d',
  'radial3d',
  'mirror3d',
  'grid3d',
  'align3d',
  'helix3d',
  'bezier3d',
  'arc3d',
  'polyhedron3d',
  'revolve3d',
  'torus3d',
  'ellipsoid3d',
  'capsule3d',
  'tube3d',
  'prism3d',
  'pyramid3d',
  'frustum3d',
  'vector3d',
  'cone3d',
  'cylinder3d',
  'plane3d',
  'conefrustum3d',
  'dihedral3d',
  'lineplane3d',
  'pointplane3d',
  'skewline3d',
  'lineangle3d',
  'pointline3d',
  'relation3d',
  'circumsphere3d',
  'insphere3d',
  'euler3d',
  'centroid3d',
  'solidmetrics3d',
  'sectionsphere3d',
  'circumcircle3d',
  'sphericalcap3d',
  'spheresector3d',
  'sphericalwedge3d',
  'spheresphere3d',
  'sectioncylinder3d',
  'sectioncone3d',
  'sectionpyramid3d',
  'sectionprism3d',
  'sectioncuboid3d',
  'sectionoctahedron3d',
  'sectiontetrahedron3d',
  'sectionicosahedron3d',
  'sectiondodecahedron3d',
  'sectionplatonic3d',
  'greatcircle3d',
  'sphericaltriangle3d',
  'planeplane3d',
  'threeview3d',
  'bisectorplane3d',
  'deguatetrahedron3d',
  'threeperp3d',
  'tetrahedronvolume3d',
  'tetrahedronortho3d',
  'cubeballs3d',
  'medialtetrahedron3d',
  'tetraballs3d',
  'octaballs3d',
  'exsphere3d',
  'prismatoid3d',
  'icoballs3d',
  'dodecaballs3d',
  'dualpolyhedron3d',
  'surfacepath3d',
  'cylunfold3d',
  'coneunfold3d',
  'inscribedtetra3d',
  'varignon3d',
  'frustunfold3d',
  'disphenoid3d',
  'platonicdihedral3d',
  'apollonius3d',
  'zunheng3d',
  'zuhengzone3d',
  'zuhengwedge3d',
  'zuhengsector3d',
  'archimedes3d',
  'paraboloid3d',
  'pappus3d',
  'steinmetz3d',
  'tricylinder3d',
  'spherezone3d',
  'dandelin3d',
  'dandelinhyper3d',
  'dandelinpara3d',
  'viviani3d',
  'loxodrome3d',
  'conicdirectrix3d',
  'torusknot3d',
  'helicoid3d',
  'catenoid3d',
  'mobius3d',
  'hyperboloid3d',
  'hyperbolicparaboloid3d',
  'enneper3d',
  'pseudosphere3d',
  'twohyperboloid3d',
  'dini3d',
  'kleinbottle3d',
  'romansurface3d',
  'scherk3d',
  'scherk2nd3d',
  'cleliacurve3d',
  'villarceau3d',
  'toruslink3d',
  'conjugateenneper3d',
  'boysurface3d',
  'crosscap3d',
  'torusgeodesic3d',
  'torusgeodesiclink3d',
  'whitneyumbrella3d',
  'unduloid3d',
  'nodoid3d',
  'bour3d',
  'dupincyclide3d',
  'pluckerconoid3d',
  'cayleyruledcubic3d',
  'wallisconicaledge3d',
  'bohemiandome3d',
  'monkeysaddle3d',
  'tesseract3d',
  'sixteencell3d',
  'twentyfourcell3d',
  'sixhundredcell3d',
  'onehundredtwentycell3d',
  'clebschcubic3d',
  'hopffibration3d',
  'pentachoron3d',
  'darbouxcyclide3d',
  'kusner3d',
  'henneberg3d',
]);

/**
 * Frozen prefix snapshots of the 3D command registry, for compatibility with
 * historical tests that assert stable command-set lengths. Derived from the
 * canonical registry — never a separate copy. Index N holds the first N+9 ops
 * (index 0 is the original 10-op base set).
 */
export const COMPLETE_PREFIXES = Object.freeze(
  Object.freeze(Array.from({ length: 46 }, (_, i) => Object.freeze(BOARD3D_ALL_CMDS.slice(0, i === 0 ? 10 : 9 + i)))),
);
