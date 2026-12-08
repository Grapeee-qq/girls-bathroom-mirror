# Girls’ Bathroom Mirror / 女生洗手间口红镜子

以提供的录屏为视觉参考，浏览器本地运行的镜像摄像头互动拍照亭。使用原生 Canvas、MediaPipe Tasks Vision 0.10.21 与官方 Hand Landmarker 模型，无需 API 密钥。

## 启动

在项目目录执行：

    python3 -m http.server 4173 --directory dist

打开 http://localhost:4173 。线上部署使用 HTTPS；不要双击 HTML 文件。推荐最新版 Chrome 或 Safari。

## 捏合落笔修复

- 在新的捏合发生时，将原始接受点、第一层平滑点、实际画笔位置一起重置到当前食指位置，清除悬停追赶路径。
- 捏合静止只定位笔尖，不创建笔画，也不留下点；平滑后的手指相对捏合起点移动至少 max(2 CSS px, 屏宽 × 0.002) 后，才从该捏合起点开始绘画。
- 每次新的捏合使用独立起点；继续保留现有双层平滑、两帧释放、250ms 追踪容错和擦除模式行为。
- 使用生产 animateHand 函数进行回归：悬停不画、静止捏合不画、首次移动不包含悬停路径、释放后重新捏合不连接上一笔。

运行：

    node tests/pinch-start.test.mjs

## 握拳擦除

擦除直径按拳头关键点在当前镜像视频 cover 裁切中的投影估算，覆盖拳头包围盒并保留少量边缘余量；摄像头前靠近变大，远离变小。尺寸采用 0.35 平滑，圆形指示与实际擦除使用同一 CSS 像素直径。每个擦除点独立保存直径，支持移动过程中及原地改变大小；重放使用变半径圆盘的公切线连接，避免撤销、缩放和导出时范围变化。鼠标备用橡皮直径也由镜宽 7.5% 增至 12%。


切换到擦除模式后，四指弯曲握拳并移动，以拳心附近作为橡皮位置。张开手后停止擦除；鼠标橡皮擦仍可用。口红模式不会因为检测到拳头自动切换模式。握拳经过色号栏时暂停手势选色，避免误切色号。

运行：

    node tests/fist.test.mjs

## 操作

- 打开镜子并允许摄像头，或先用鼠标体验。
- 口红模式：拇指食指捏合落笔，松开抬笔；鼠标 / 触控板按住拖动书写。
- 擦除模式：握拳在镜面移动，或鼠标按住局部擦除。口红模式下不会因另一只手握拳而擦除。
- 右侧六种口红色号：指尖移到色块停留约 0.52 秒，进度圈填满后选中；也可鼠标点击。选色区域暂停书写。默认中粗，可循环切换细 / 中 / 粗。
- 撤销支持最近的绘画、局部擦除和清空；也可使用 Cmd/Ctrl+Z。
- 底部五种滤镜只作用于摄像头画面，保留字迹原色。
- 红色快门开始三秒倒计时，随后进入预览，可下载 PNG、重拍或继续编辑。
- 手势拍照需先显式开启。双手各摆 L 形（伸出食指、拇指，其余手指收拢），相隔一定距离，保持约 1.1 秒触发倒计时。此模式暂停绘画和擦除；识别不成功时始终可点快门。Esc 取消拍照模式或倒计时。
- 切离页面、关闭页面或点击摄像头 OFF 会释放摄像头；返回时重新开启。

## 镜面凝结渲染（本次修改）

保留红砖墙、镜面几何和霓虹边框、UI、色号、摄像头初始化及手势状态机。只调整镜面内部的合成链路。

- Layer 1：原有 video 实时镜像，保留清晰中央和已有滤镜，不新建摄像头流。
- Layer 2：隐藏 Canvas Fog Map，逐像素生成四角不对称的低频扭曲包络、多尺度噪声和局部雾团浓度。地图与轻微浓度变化图在尺寸变化时缓存，500ms 混合一次，约 22 秒的慢速浓度相位；无平移烟雾和闪烁。
- Layer 3：同一 video 的降采样副本，14 CSS px Gaussian Blur、brightness 1.09、contrast 0.87、暖白混合 0.20，通过 destination-in 乘以浓度地图。Canvas.filter 不可用时使用低分辨率、可复用缓冲区的显式可分离 Gaussian 卷积。
- 雾气和细小凝结水珠均在口红下方；旧的浅色玻璃渐变被移除。源视频 crop 与镜像仍使用原 cover 几何。
- 普通雾化更新上限约 10fps，书写时约 6fps，按耗时自适应降频；噪声不在逐帧重算。内部缓冲 Canvas 只创建一次，DPR 上限 2，大屏雾化表面另有限制像素预算；字迹分辨率不变。
- 图片导出在清晰摄像头之后、口红之前合成同一份雾化反射与凝结细节。

验证：

    node tests/fog-density.test.mjs
    node tests/tracking.test.mjs

像素检查：约 78.66% 的镜面为清晰区域（雾 Alpha <= 0.015），中央 Alpha 为 0，最大雾 Alpha 约 0.345。原始棋盘反射的局部方差约 6707，雾化副本约 0.018；中央像素不变，雾区上方的口红像素保持原色。DPR 1/2、resize、destination-in 状态恢复、无新增 Canvas，以及无 Canvas.filter 的 Gaussian 回退均通过。

浏览器实际运行合成视频 + MediaPipe Worker：约 60fps，显示帧 P95 17.6ms，主线程雾层更新时间 P95 0.6ms。成功预览并下载 2880×1800 PNG，包含雾化反射和清晰爱心，不包含操作 UI。此数据是本机合成视频测试，不代表所有设备或真人摄像头环境。本轮内置浏览器的真实摄像头请求在 25 秒后超时，因此尚未完成真人反射验收。

## 追踪与绘画系统（保持原实现）

上轮追踪修改保留。雾化改造时 style.css、index.html、engine.js、tracking.js 和 tracker-worker.js 保持字节一致，scene.js 只替换旧的镜面水汽叠层。本次落笔修复仅调整 app.js、tracking.js 及测试，不修改雾气、笔刷和 UI。

### 原有识别方式

使用 MediaPipe Tasks Vision 0.10.21 的 Hand Landmarker，在 Worker 中同步调用 detectForVideo；不是旧版 Hands 的 hands.send。主线程通过一个 requestAnimationFrame 循环提交视频帧，trackingBusy 保证只有一个在途任务。识别输入为 640 像素宽，普通书写单手、明确开启手势拍照时双手。

原来用拇指尖 / 食指尖距离除以食指掌指关节 / 小指掌指关节距离，开始 / 结束阈值为 0.27 / 0.43。坐标采用随时间变化的平滑与 12ms 显示跟随；丢手会立即结束笔画，一帧释放就抬笔。笔迹已有中点曲线采样和蜡质纹理印章，但没有显式 quadraticCurveTo 的曲线膏体底层。

### 核心算法

- 参数集中在 dist/tracking.js 的 TRACKING_DEFAULTS，可针对设备调整；默认原始食指坐标插值为 0.45，每次显示帧实际画笔跟随为 0.22。首次识别初始化到当前坐标，避免从屏幕原点滑入。
- 捏合比例为食指尖 8 / 拇指尖 4 的像素距离，除以手腕 0 / 中指掌指关节 9 的像素距离；小于 0.22 落笔，大于 0.38 连续两帧才抬笔，中间保持状态。一次释放噪声不会拆分笔画；确认释放期间暂停添加点，减少误拖尾。
- 250ms 内丢手保留当前笔画，冻结位置且不猜测轨迹，重获后优先续写。到期、越界、模式切换或不合理的大幅重获位移才重新落笔。异常坐标和单帧瞬移被当作无效样本。
- 以 viewport CSS 宽度 × 0.0006 过滤微小位移。原始点相对上次接受位置累计，允许真实小幅运动积累；绘画追加点也使用相同阈值。
- 每次捏合对应一个持久操作与点列。相邻坐标中点构造连续二次曲线，增量 quadraticCurveTo 曲线膏体与原有蜡质纹理叠加，已完成曲段保留，短笔尾独立预览、收笔时合并。撤销、擦除和导出继续重放同一操作数据。
- 保留单一显示循环与一个在途 Worker 识别任务，移除固定 28ms 提交节流；只有新视频帧且上一任务完成才提交。过时摄像头帧关闭并丢弃，不排队。
- 所有轨迹使用 CSS 像素，Canvas transform 统一应用 devicePixelRatio、上限 2。归一化保存和镜像 cover 映射保持原方案。

### 测试与已知边界

运行无外部依赖的状态机检查：

    node tests/tracking.test.mjs

本轮已执行：

| 检查 | 实际结果与范围 |
| --- | --- |
| 0.45 / 0.22、0.22 / 0.38 边界 | 精确数值断言通过 |
| 快速移动、缓慢圆周、中文横竖转角式轨迹 | 合成坐标回放中均保留一笔，无人为断笔；不是实际真人写中文 |
| 短暂遮挡 | 浏览器注入生产 trackHands / animateHand / renderer 的约 170ms 遮挡，仍为同一笔，遮挡期间不新增点 |
| 丢失期限 | 249ms 保持，250ms 结束；超时重获不跨屏连接 |
| 静止噪声 | 1440px 屏宽下 ±0.25px 的 3 秒合成噪声不创建笔画（0 个点） |
| 快速释放状态 | 单帧释放噪声不抬笔，连续两帧释放抬笔；丢失打断释放确认序列 |
| 识别队列 | 200 次显示提交尝试仅一个在途任务；取消摄像头的未提交旧帧关闭并丢弃 |
| Canvas / 导出 | DPR 1 与 2、15 种视频 / 镜面几何组合通过；实时最终笔迹与重放逐像素一致，撤销 / 擦除 / 清空检查通过 |
| 浏览器完整链路 | 合成关键点测试通过，一笔 112 个点，无浏览器错误；轨迹测试图明确标记为合成测试 |
| 真实摄像头 | 当前内置浏览器请求 25 秒超时，未能完成真人七项验收 |

30Hz 识别输入、60Hz 显示、1000 CSS px/s 匀速轨迹中，指定默认平滑系数本身平均产生约 108.2ms 跟随延迟，不含摄像头与模型耗时。因此不能声称“无明显拖尾”已经验收通过。默认值按需求保留，参数可调；没有用预测位置掩盖延迟。

测试临时页面与合成注入脚本已从发布目录移除。人像仅在本地内存处理，不上传；保存照片仍需用户主动下载。

## 依赖

MediaPipe Tasks Vision 0.10.21（Apache-2.0）与 Google 官方 Hand Landmarker 模型已随项目提供。所有运行文件来自本站，无运行时外部 CDN。上传的参考视频没有打包或发布到网页。


### 2026-12-01 · Supplied Christmas bathroom photograph
- Replaced the procedural wall with `assets/bathroom-christmas.png`, copied unchanged from the supplied image. The CSS background uses cover, left top, no-repeat.
- Removed the former Canvas tile/graffiti renderer. Camera, ink, frame and controls retain their previous layering and behavior.
- Preview leaves the scene transparent outside the frame. PNG export uses the same image, cover scale and left/top anchor; photo capture waits for image loading.
- Browser QA at 1024×768, 1440×900 and 1920×1080: aspect-preserving crop, top/left anchoring, mouse writing, photo preview at 3840×2160, no UI in the photograph, no current-page runtime errors. No new live-human camera test for this background-only change.
- Existing geometry, pinch and curved live/replay checks pass.

- Smaller mirror revision: image-anchored left edge at source x=470, 64% viewport height, top=15.5%; Merry remains visible and only the trailing Christmas lettering is occluded. Camera mapping, ink, export and mirror-bound UI share the same geometry. Browser check at 1024×768 and 1440×900, including mouse writing and photo preview; mapping/replay, fist and pinch-start tests pass.

- Centered layout revision: mirror center is exactly (50% viewport width, 50% viewport height), width/height both 64%. Edited a sibling background asset `bathroom-balanced.png` to place Merry on the upper left and Christmas on the lower right with natural occlusion; original image preserved. CSS and PNG export share the new image. Checked 1440×900 and 1920×1080, mouse ink, photo preview and geometry/fist regression checks.

- Soft vignette: a transparent center fading to 20% dark warm-black only at the far corners, applied to the photographic background in CSS and with the matching farthest-corner ellipse in PNG export. Mirror/ink/controls stay above it.

- Automatic frame gesture photography: hold opposing two-hand L pose ~850 ms to start 3-2-1 automatically, without entering photo mode. Drawing/erasing pauses during pose confirmation; release for 500 ms to rearm after one capture. Brief (180 ms) landmark dropouts are tolerated.
- Model now detects two hands in the existing single-flight worker. When an unpinched single hand is found, a bounded orientation probe (at most once/750 ms) can recover the hidden second hand; successful mirrored results map back into original video coordinates. Pinch writing stays single-pass.
- Local reference-photo verification with the actual model/Worker: normal 20/20 matches; mirrored fallback recovered two hands and matched 12/20 initial frames. End-to-end mirrored photo-as-video input automatically displayed 3,2,1 and generated a 2520×2466 preview in 4.8 seconds without a shutter click. This is a local reference-video test, not a live-human webcam acceptance claim. Reference portrait and temporary pages were removed and never added to dist or Git.
- `node tests/photo-pose.test.mjs` checks shape rejection, stable hold, short dropouts, release-to-rearm, production auto dispatch, ink suspension and the actual 3-2-1 timer. Tracking, pinch-start, fist and geometry/ink replay checks pass.

- Writing priority fix: removed the unconditional 200 ms rejection of latest single-flight inference results. Accept up to 650 ms and adapt the 250–650 ms loss window to observed cadence; genuinely stale frames still lift the pen. Slow input intervals use time-adjusted first-layer smoothing to avoid retaining extra positional lag.
- Pinch writing now requests one hand and never runs orientation probes. The worker briefly discovers two hands while unpinched/idle, or when the photo pose is pending; immediately returns to one-hand priority on pinch. Active writing also prevents gesture palette selection from cutting the stroke. UI and brush appearance unchanged.
- `writing-priority.test.mjs` confirms continuous ink with 280 ms latest samples, bounded loss, and 50 inferences for 50 pinch frames. All prior tracking, pinch-start, fist, photo-pose and geometry/replay checks pass. Real model photo regression: 40/40 normal, 30/40 mirrored matches, one automatic photo trigger each. No live-human writing acceptance claim. Local reference photo removed before publication.

- Fullscreen/half-heart fix: pinch scale now uses the larger of wrist-to-middle length and 95% palm width, preventing wrist foreshortening from falsely releasing a held pinch. Intentional release thresholds remain unchanged.
- Mirror/canvas layout now measures the rendered scene box; fullscreenchange, visualViewport resize and ResizeObserver use a coalesced rAF resize handler. Repeated unchanged dimensions no longer reset the current stroke. Camera transform, clip bounds, canvas DPR and UI anchors update together.
- `fullscreen-heart.test.mjs` reproduces second-half pen loss with the old ruler and verifies a continuous heart after the fix at four sizes through 2560×1440. Actual browser synthetic trajectory at 1920×1080 (DPR1) produces one stroke, 277 points and the full heart; ordinary 840×822 DPR2 rendering also produced a complete heart. IAB native fullscreen enters briefly then automatically exits, so sustained native fullscreen and live-human camera writing remain unverified.

- Supplied background revision: replaced the previous photograph with `assets/bathroom-wine-christmas.png` from `/Users/putao/Downloads/酒红圣诞浴室背景.png`. CSS preview and PNG export both use cover scaling anchored left/top with the existing light vignette. The previous two background assets were removed from the runtime bundle.
- The centered mirror is now exactly 4:3: width is the smaller of 64% of scene width and 68% of scene height times 4/3. All camera cover mapping, ink replay, fog, controls and PNG capture still derive from the shared `geometry()` result.
- Browser checked at 1280×720, 1440×900 and 1920×1080: left-side writing and right-side light/decor remain visible, with no mirror/control overlap. In mouse mode a stroke rendered inside the resized mirror; the 3-2-1 photo preview contained the new room, the 4:3 mirror and ink without controls. The new `mirror-aspect.test.mjs` and existing geometry, hand tracking, writing and photo checks pass. No new live-human webcam test was performed for this visual change.

- Fullscreen background revision: the fullscreen document/main now explicitly fill the viewport while keeping the supplied bathroom image on `background-size: cover`. The procedural bottom counter, basins, faucet, perfume and lipstick render only in the regular view; fullscreen reveals the photograph to the bottom edge. The export uses the same fixture state as the preview.
- Switching fullscreen with unchanged scene dimensions repaints the static room without resetting hand tracking or ink. The single rAF loop also reconciles fullscreen state if a browser misses a resize notification. `fullscreen-heart.test.mjs` verifies entry/exit redraw and no pen reset; Canvas QA verifies the bottom pixels are transparent in fullscreen and occupied by the regular counter. IAB's native fullscreen auto-exits during automation, so a sustained native fullscreen screenshot remains unverified.
