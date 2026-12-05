/* ============================================================
   THIENGLOWUP (HT GLOWUP) — app.js v2
   - Fix triệt để:
     1) Ánh xạ toạ độ chính xác 100% theo tỷ lệ ảnh thực (contain) & video (cover)
     2) Khoá 15 điểm mốc trong vùng khuôn mặt, không cho kéo ra ngoài cổ/nền
     3) Chuyển Camera <-> Ảnh thư viện sạch sẽ, không bao giờ đè hình
     4) Bấm "Quét & Chấm điểm" dừng live-loop & chốt cứng số điểm, không nhảy loạn
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var engine = window.HTFace.create();

  var frame = $('#stageFrame');
  var video = $('#cam');
  var photo = $('#photo');
  var overlay = $('#overlay');
  var octx = overlay.getContext('2d');
  var hint = $('#stageHint');

  var btnScan = $('#btnScan');
  var btnCamera = $('#btnCamera');
  var btnSwitchCam = $('#btnSwitchCam');
  var cameraSelect = $('#cameraSelect');
  var btnDots = $('#btnDots');
  var btnResetPts = $('#btnResetPts');
  var fileInput = $('#fileInput');

  var scAvatar = $('#scAvatar');
  var numOverall = $('#numOverall');
  var numPotential = $('#numPotential');
  var barOverall = $('#barOverall');
  var barPotential = $('#barPotential');
  var scRows = $('#scRows');
  var chipTier = $('#chipTier');
  var chipType = $('#chipType');
  var adviceBox = $('#advice');
  var adviceGrid = $('#adviceGrid');

  var showDots = true;
  var mode = 'camera';
  var camStream = null;
  var liveLoop = null;
  var isLocked = false; // Khoá kết quả sau khi bấm Quét & Chấm điểm
  var currentFacing = 'user';
  var videoDevices = [];

  var latestLm = null;
  var custom15 = null;
  var faceBounds = null;
  var manualEdited = false;
  var draggingKey = null;
  var hoverKey = null;
  var lastReport = null;
  var capturedFrame = null;

  var GROUP_META = [
    { key: 'eline',    label: 'Mũi / Môi E-Line',      ico: '◈' },
    { key: 'jaw',      label: 'Cằm / Góc hàm',         ico: '⌣' },
    { key: 'eyes',     label: 'Mắt & Chân mày',        ico: '◉' },
    { key: 'symmetry', label: '3 Tầng mặt & Cân đối', ico: '☰' }
  ];

  var toastEl;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove('show'); }, 3000);
  }

  /* ---------- COPY ZALO 0833370470 ---------- */
  function copyZalo() {
    var phone = '0833370470';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(phone).then(function () {
        toast('Đã sao chép Zalo Support: 0833370470');
      }).catch(function () { fallbackCopy(phone); });
    } else {
      fallbackCopy(phone);
    }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('Đã sao chép Zalo Support: ' + text); }
    catch (e) { toast('Zalo Support: ' + text); }
    document.body.removeChild(ta);
  }

  ['#navCopyZalo', '#scCopyZalo', '#zaloCopyBtn'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('click', copyZalo);
  });
  $$('.copy-zalo-trigger').forEach(function (b) { b.addEventListener('click', copyZalo); });

  /* ---------- HIỆU ỨNG CON TRỎ HÀO QUANG MƯỢT MÀ ---------- */
  var cGlow = $('#cursorGlow');
  var cRing = $('#cursorRing');
  if (cGlow && cRing && window.matchMedia('(pointer: fine)').matches) {
    var mx = -500, my = -500, gx = -500, gy = -500, rx = -500, ry = -500;
    document.addEventListener('mousemove', function (e) {
      mx = e.clientX; my = e.clientY;
      cGlow.style.opacity = '1';
      cRing.style.opacity = '1';
    });
    document.addEventListener('mouseleave', function () {
      cGlow.style.opacity = '0';
      cRing.style.opacity = '0';
    });
    (function animateCursor() {
      gx += (mx - gx) * 0.14;
      gy += (my - gy) * 0.14;
      rx += (mx - rx) * 0.28;
      ry += (my - ry) * 0.28;
      cGlow.style.left = gx + 'px';
      cGlow.style.top = gy + 'px';
      cRing.style.left = rx + 'px';
      cRing.style.top = ry + 'px';
      requestAnimationFrame(animateCursor);
    })();
    document.addEventListener('mouseover', function (e) {
      if (e.target.closest('button, a, label, select, .card')) cRing.classList.add('active');
      else cRing.classList.remove('active');
    });
  }

  /* ---------- SCROLL REVEAL ---------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.08 });
  $$('.reveal').forEach(function (el) { io.observe(el); });

  /* ---------- TÍNH VÙNG HIỂN THỊ THỰC TẾ CỦA MEDIA TRONG STAGE-FRAME ---------- */
  function getMediaRenderBox(canvasW, canvasH) {
    var mediaW = 0, mediaH = 0, fit = 'cover';
    if (mode === 'upload' && photo.naturalWidth) {
      mediaW = photo.naturalWidth;
      mediaH = photo.naturalHeight;
      fit = 'contain';
    } else if (mode === 'camera' && video.videoWidth) {
      mediaW = video.videoWidth;
      mediaH = video.videoHeight;
      fit = 'cover';
    }
    if (!mediaW || !mediaH) return { x: 0, y: 0, w: canvasW, h: canvasH };

    var scale = (fit === 'contain')
      ? Math.min(canvasW / mediaW, canvasH / mediaH)
      : Math.max(canvasW / mediaW, canvasH / mediaH);

    var rw = mediaW * scale;
    var rh = mediaH * scale;
    return {
      x: (canvasW - rw) / 2,
      y: (canvasH - rh) / 2,
      w: rw,
      h: rh
    };
  }

  function sizeOverlay() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = frame.clientWidth || 360;
    var h = frame.clientHeight || 450;
    if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
      overlay.width = Math.round(w * dpr);
      overlay.height = Math.round(h * dpr);
    }
    return dpr;
  }

  function redraw() {
    var dpr = sizeOverlay();
    var box = getMediaRenderBox(overlay.width, overlay.height);
    window.HTFace.drawOverlay(octx, latestLm, custom15, overlay.width, overlay.height, {
      dpr: dpr,
      dots: showDots,
      box: box,
      activeKey: draggingKey || hoverKey
    });
  }
  window.addEventListener('resize', redraw);

  /* ---------- KÉO THẢ 15 ĐIỂM MỐC (KHOÁ CHẶT TRONG VÙNG MẶT) ---------- */
  function getNormPointer(e) {
    var rect = overlay.getBoundingClientRect();
    var clientX = e.touches ? e.touches[0].clientX : e.clientX;
    var clientY = e.touches ? e.touches[0].clientY : e.clientY;
    var px = clientX - rect.left;
    var py = clientY - rect.top;

    var box = getMediaRenderBox(rect.width, rect.height);
    var nx = (px - box.x) / Math.max(1, box.w);
    var ny = (py - box.y) / Math.max(1, box.h);

    var b = faceBounds || { minX: 0.15, maxX: 0.85, minY: 0.10, maxY: 0.90 };
    return {
      rawX: nx,
      rawY: ny,
      clampedX: Math.max(b.minX, Math.min(b.maxX, nx)),
      clampedY: Math.max(b.minY, Math.min(b.maxY, ny))
    };
  }

  function findNearest15(nx, ny) {
    if (!custom15) return null;
    var bestKey = null, bestDist = 0.05;
    Object.keys(custom15).forEach(function (k) {
      var p = custom15[k];
      var d = Math.hypot(p.x - nx, p.y - ny);
      if (d < bestDist) { bestDist = d; bestKey = k; }
    });
    return bestKey;
  }

  function onPointerDown(e) {
    if (!custom15 || !showDots) return;
    var pt = getNormPointer(e);
    var hit = findNearest15(pt.rawX, pt.rawY);
    if (hit) {
      draggingKey = hit;
      manualEdited = true;
      overlay.classList.add('dragging');
      e.preventDefault();
      redraw();
    }
  }

  function onPointerMove(e) {
    if (!custom15 || !showDots) return;
    var pt = getNormPointer(e);
    if (draggingKey) {
      e.preventDefault();
      custom15[draggingKey].x = pt.clampedX;
      custom15[draggingKey].y = pt.clampedY;
      redraw();
      computeAndRender(false);
    } else {
      var h = findNearest15(pt.rawX, pt.rawY);
      if (h !== hoverKey) { hoverKey = h; redraw(); }
    }
  }

  function onPointerUp() {
    if (draggingKey) {
      draggingKey = null;
      overlay.classList.remove('dragging');
      redraw();
      computeAndRender(true);
    }
  }

  overlay.addEventListener('mousedown', onPointerDown);
  window.addEventListener('mousemove', onPointerMove);
  window.addEventListener('mouseup', onPointerUp);
  overlay.addEventListener('touchstart', onPointerDown, { passive: false });
  window.addEventListener('touchmove', onPointerMove, { passive: false });
  window.addEventListener('touchend', onPointerUp);

  btnResetPts.addEventListener('click', function () {
    manualEdited = false;
    isLocked = false;
    if (latestLm) {
      custom15 = window.HTFace.extract15(latestLm);
      faceBounds = window.HTFace.getFaceBounds(latestLm);
      redraw();
      computeAndRender(true);
      toast('Đã đặt lại 15 điểm mốc về vị trí AI chuẩn.');
    }
    if (mode === 'camera' && camStream) startLiveTracking();
  });

  /* ---------- CHỤP KHUNG HÌNH ---------- */
  function grabSource() {
    var src, W, H;
    if (mode === 'camera' && video.videoWidth) {
      src = video; W = video.videoWidth; H = video.videoHeight;
    } else if (mode === 'upload' && photo.naturalWidth) {
      src = photo; W = photo.naturalWidth; H = photo.naturalHeight;
    } else {
      return null;
    }
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var cx = c.getContext('2d');
    if (mode === 'camera' && currentFacing === 'user') {
      cx.translate(W, 0);
      cx.scale(-1, 1);
    }
    cx.drawImage(src, 0, 0, W, H);
    return { canvas: c, ctx: cx, W: W, H: H };
  }

  function updateAvatar(g) {
    if (!g) return;
    var c = document.createElement('canvas');
    c.width = 140; c.height = 140;
    var cx = c.getContext('2d');
    var s = Math.min(g.W, g.H);
    cx.drawImage(g.canvas, (g.W - s) / 2, (g.H - s) / 2, s, s, 0, 0, 140, 140);
    scAvatar.src = c.toDataURL('image/jpeg', 0.88);
  }

  /* ---------- TÍNH ĐIỂM & HIỂN THỊ ---------- */
  function computeAndRender(withAdvice) {
    if (!latestLm && !custom15) return;
    var W = (mode === 'upload' && photo.naturalWidth) ? photo.naturalWidth : (video.videoWidth || 400);
    var H = (mode === 'upload' && photo.naturalHeight) ? photo.naturalHeight : (video.videoHeight || 500);
    var rep = window.HTFace.measure(latestLm || [], custom15, W, H);
    lastReport = rep;

    numOverall.textContent = rep.overall;
    numPotential.textContent = rep.potential;
    barOverall.style.width = rep.overall + '%';
    barPotential.style.width = rep.potential + '%';

    scRows.innerHTML = '';
    GROUP_META.forEach(function (item) {
      var val = rep.groups[item.key];
      var li = document.createElement('li');
      li.className = 'sc-row';
      li.innerHTML =
        '<span class="ico">' + item.ico + '</span>' +
        '<span class="lbl">' + item.label + '</span>' +
        '<span class="track"><i class="fill" style="width:' + val + '%"></i></span>' +
        '<span class="val">' + val + '</span>';
      scRows.appendChild(li);
    });

    chipTier.textContent = rep.tier;
    chipType.textContent = rep.type;

    if (withAdvice) {
      adviceBox.hidden = false;
      adviceGrid.innerHTML = '';
      GROUP_META.forEach(function (item) {
        var val = rep.groups[item.key];
        var t = window.HTFace.tipsFor(item.key, val);
        var card = document.createElement('article');
        card.className = 'adv card ' + t.band;
        card.innerHTML =
          '<div class="adv-head"><span class="adv-score">' + val + '</span><h4>' + item.label + '</h4></div>' +
          '<ul>' + t.items.map(function (txt) { return '<li>' + txt + '</li>'; }).join('') + '</ul>';
        adviceGrid.appendChild(card);
      });
    }
  }

  /* ---------- QUÉT & CHỐT ĐIỂM (KHÔNG BỊ NHẢY SỐ) ---------- */
  function scan() {
    var g = grabSource();
    if (!g) {
      toast('Vui lòng bật camera hoặc chọn ảnh từ thư viện trước.');
      return;
    }

    // Dừng live tracking để chốt kết quả ổn định
    stopLiveTracking();
    isLocked = true;
    frame.classList.add('scanning');
    btnScan.disabled = true;

    engine.detect(g.canvas).then(function (rawLm) {
      frame.classList.remove('scanning');
      btnScan.disabled = false;

      if (!rawLm) {
        isLocked = false;
        toast('Chưa thấy rõ khuôn mặt. Hãy đưa mặt vào giữa khung và đủ sáng nhé!');
        if (mode === 'camera' && camStream) startLiveTracking();
        return;
      }

      latestLm = rawLm;
      faceBounds = window.HTFace.getFaceBounds(rawLm);
      if (!manualEdited || !custom15) {
        custom15 = window.HTFace.extract15(rawLm);
      }
      capturedFrame = {
        canvas: g.canvas,
        W: g.W,
        H: g.H,
        lm: JSON.parse(JSON.stringify(rawLm))
      };

      frame.classList.add('has-face');
      updateAvatar(g);
      redraw();
      computeAndRender(true);
      toast('Đã chốt điểm thành công! Kéo chấm trong khung mặt để tinh chỉnh.');
    }).catch(function () {
      frame.classList.remove('scanning');
      btnScan.disabled = false;
      isLocked = false;
      toast('Đang khởi tạo AI nhận diện, vui lòng bấm lại sau 1 giây.');
    });
  }

  /* ---------- BÁM CHẤM THỜI GIAN THỰC (CHỈ KHI CHƯA CHỐT ĐIỂM) ---------- */
  function startLiveTracking() {
    stopLiveTracking();
    if (isLocked) return;
    var busy = false;
    function loop() {
      if (mode !== 'camera' || !camStream || isLocked) return;
      if (!busy && video.readyState >= 2 && video.videoWidth > 0) {
        busy = true;
        var g = grabSource();
        if (g) {
          engine.detect(g.canvas).then(function (rawLm) {
            busy = false;
            if (rawLm && mode === 'camera' && !isLocked) {
              latestLm = rawLm;
              faceBounds = window.HTFace.getFaceBounds(rawLm);
              if (!manualEdited) {
                custom15 = window.HTFace.extract15(rawLm);
              }
              frame.classList.add('has-face');
              redraw();
              computeAndRender(false);
            }
            if (!isLocked) liveLoop = requestAnimationFrame(loop);
          }).catch(function () {
            busy = false;
            if (!isLocked) liveLoop = requestAnimationFrame(loop);
          });
          return;
        }
        busy = false;
      }
      if (!isLocked) liveLoop = requestAnimationFrame(loop);
    }
    liveLoop = requestAnimationFrame(loop);
  }

  function stopLiveTracking() {
    if (liveLoop) { cancelAnimationFrame(liveLoop); liveLoop = null; }
  }

  /* ---------- QUẢN LÝ CAMERA & CHUYỂN CHẾ ĐỘ SẠCH SẼ ---------- */
  function listCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(function (devices) {
      videoDevices = devices.filter(function (d) { return d.kind === 'videoinput'; });
      if (videoDevices.length > 1) {
        btnSwitchCam.hidden = false;
        cameraSelect.hidden = false;
        cameraSelect.innerHTML = '';
        videoDevices.forEach(function (d, idx) {
          var opt = document.createElement('option');
          opt.value = d.deviceId;
          opt.textContent = d.label || ('Camera ' + (idx + 1));
          cameraSelect.appendChild(opt);
        });
      }
    }).catch(function () {});
  }

  function clearStageData() {
    latestLm = null;
    custom15 = null;
    faceBounds = null;
    manualEdited = false;
    isLocked = false;
    octx.clearRect(0, 0, overlay.width, overlay.height);
    frame.classList.remove('has-face');
  }

  function openCamera(deviceId) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('Trình duyệt không hỗ trợ Camera hoặc trang chưa chạy qua HTTPS.');
      return;
    }

    // Ẩn và xoá sạch ảnh thư viện cũ để không bao giờ bị đè lên camera
    photo.hidden = true;
    photo.style.display = 'none';
    photo.removeAttribute('src');

    closeCamera(false);
    clearStageData();

    var constraintsList = [];
    if (deviceId) constraintsList.push({ video: { deviceId: { exact: deviceId } }, audio: false });
    constraintsList.push({ video: { facingMode: { ideal: currentFacing }, width: { ideal: 720 }, height: { ideal: 960 } }, audio: false });
    constraintsList.push({ video: { facingMode: currentFacing }, audio: false });
    constraintsList.push({ video: true, audio: false });

    function tryNext(index) {
      if (index >= constraintsList.length) {
        toast('Không mở được camera. Vui lòng cấp quyền Camera cho trình duyệt.');
        return;
      }
      navigator.mediaDevices.getUserMedia(constraintsList[index])
        .then(function (stream) {
          camStream = stream;
          video.srcObject = stream;
          video.hidden = false;
          video.style.display = 'block';
          video.classList.toggle('mirrored', currentFacing === 'user');
          return video.play();
        })
        .then(function () {
          listCameras();
          hint.querySelector('p').textContent = 'Đang nhận diện khuôn mặt...';
          hint.querySelector('span').textContent = 'Bấm "Quét & Chấm điểm" bất cứ lúc nào để chốt điểm số';
          engine.init().then(startLiveTracking);
        })
        .catch(function () {
          tryNext(index + 1);
        });
    }

    tryNext(0);
  }

  function closeCamera(clearCanvas) {
    stopLiveTracking();
    if (camStream) {
      camStream.getTracks().forEach(function (t) { t.stop(); });
      camStream = null;
    }
    video.srcObject = null;
    video.hidden = true;
    video.style.display = 'none';
    if (clearCanvas !== false) {
      clearStageData();
    }
  }

  function setMode(m) {
    mode = m;
    $$('.stage-tabs .tab').forEach(function (t) { t.classList.toggle('active', t.dataset.mode === m); });
    if (m === 'camera') {
      openCamera();
    } else {
      closeCamera(true);
      photo.hidden = true;
      photo.style.display = 'none';
      hint.querySelector('p').textContent = 'Chọn ảnh từ thư viện thiết bị';
      hint.querySelector('span').textContent = 'Hỗ trợ ảnh chụp từ điện thoại & máy tính (JPG, PNG, WEBP)';
    }
  }

  function loadFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      toast('Vui lòng chọn tệp hình ảnh hợp lệ.');
      return;
    }
    mode = 'upload';
    $$('.stage-tabs .tab').forEach(function (t) { t.classList.toggle('active', t.dataset.mode === 'upload'); });
    closeCamera(true);

    var url = URL.createObjectURL(file);
    photo.onload = function () {
      video.hidden = true;
      video.style.display = 'none';
      photo.hidden = false;
      photo.style.display = 'block';
      frame.classList.add('has-face');
      URL.revokeObjectURL(url);
      scan();
    };
    photo.src = url;
  }

  /* ---------- XUẤT ẢNH THỐNG KÊ CHẤT LƯỢNG CAO ---------- */
  function downloadStatCard() {
    if (!lastReport) {
      toast('Hãy quét khuôn mặt trước để tạo bảng thống kê nhé!');
      return;
    }
    var W = 1080, H = 1350;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var cx = c.getContext('2d');

    var bgGrad = cx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#090714');
    bgGrad.addColorStop(0.5, '#120D24');
    bgGrad.addColorStop(1, '#07060D');
    cx.fillStyle = bgGrad;
    cx.fillRect(0, 0, W, H);

    var glow1 = cx.createRadialGradient(220, 200, 10, 220, 200, 520);
    glow1.addColorStop(0, 'rgba(155, 107, 255, 0.25)');
    glow1.addColorStop(1, 'transparent');
    cx.fillStyle = glow1;
    cx.fillRect(0, 0, W, H);

    var glow2 = cx.createRadialGradient(880, 1120, 10, 880, 1120, 500);
    glow2.addColorStop(0, 'rgba(95, 227, 242, 0.20)');
    glow2.addColorStop(1, 'transparent');
    cx.fillStyle = glow2;
    cx.fillRect(0, 0, W, H);

    cx.strokeStyle = 'rgba(233, 196, 106, 0.45)';
    cx.lineWidth = 3;
    cx.strokeRect(42, 42, W - 84, H - 84);

    cx.fillStyle = '#FCE4A6';
    cx.font = '700 44px Cinzel, serif';
    cx.textAlign = 'center';
    cx.fillText('THIENGLOWUP · HT GLOWUP', W / 2, 125);

    cx.fillStyle = '#9A93A8';
    cx.font = '500 22px "Be Vietnam Pro", sans-serif';
    cx.fillText('BÁO CÁO PHÂN TÍCH SINH TRẮC HỌC KHUÔN MẶT', W / 2, 168);

    var g = capturedFrame || grabSource();
    var activeLm = (capturedFrame && capturedFrame.lm) ? capturedFrame.lm : latestLm;
    var boxW = 460, boxH = 540, boxX = (W - boxW) / 2, boxY = 210;
    cx.save();
    cx.beginPath();
    cx.roundRect(boxX, boxY, boxW, boxH, 24);
    cx.clip();
    cx.fillStyle = '#05040A';
    cx.fillRect(boxX, boxY, boxW, boxH);
    if (g && g.canvas) {
      var scale = Math.min(boxW / g.W, boxH / g.H);
      var dw = g.W * scale, dh = g.H * scale;
      var dx = boxX + (boxW - dw) / 2, dy = boxY + (boxH - dh) / 2;
      cx.drawImage(g.canvas, dx, dy, dw, dh);
      window.HTFace.drawOverlay(cx, activeLm, custom15, dw, dh, {
        dpr: 1.4,
        dots: true,
        box: { x: dx, y: dy, w: dw, h: dh }
      });
    }
    cx.restore();

    cx.strokeStyle = '#E9C46A';
    cx.lineWidth = 2.5;
    cx.beginPath();
    cx.roundRect(boxX, boxY, boxW, boxH, 24);
    cx.stroke();

    cx.textAlign = 'center';
    cx.fillStyle = '#A19AB2';
    cx.font = '600 22px "Be Vietnam Pro", sans-serif';
    cx.fillText('ĐIỂM HIỆN TẠI', W * 0.30, 825);
    cx.fillText('TIỀM NĂNG TỐI ƯU', W * 0.70, 825);

    cx.fillStyle = '#FCE4A6';
    cx.font = '800 84px Cinzel, serif';
    cx.fillText(String(lastReport.overall), W * 0.30, 910);

    cx.fillStyle = '#5FE3F2';
    cx.fillText(String(lastReport.potential), W * 0.70, 910);

    cx.fillStyle = '#E9C46A';
    cx.font = '700 26px Cinzel, serif';
    cx.fillText('TIER ' + lastReport.tier + '  ·  ' + lastReport.type.toUpperCase(), W / 2, 968);

    var startY = 1025;
    GROUP_META.forEach(function (item, idx) {
      var y = startY + idx * 58;
      var val = lastReport.groups[item.key];
      cx.textAlign = 'left';
      cx.fillStyle = '#F5F2EB';
      cx.font = '600 24px "Be Vietnam Pro", sans-serif';
      cx.fillText(item.label, 120, y);

      var barX = 430, barW = 430, barH = 14;
      cx.fillStyle = 'rgba(255,255,255,0.12)';
      cx.beginPath();
      cx.roundRect(barX, y - 15, barW, barH, 7);
      cx.fill();

      var barGrad = cx.createLinearGradient(barX, 0, barX + barW, 0);
      barGrad.addColorStop(0, '#9B6BFF');
      barGrad.addColorStop(0.5, '#5FE3F2');
      barGrad.addColorStop(1, '#FCE4A6');
      cx.fillStyle = barGrad;
      cx.beginPath();
      cx.roundRect(barX, y - 15, barW * (val / 100), barH, 7);
      cx.fill();

      cx.textAlign = 'right';
      cx.fillStyle = '#FCE4A6';
      cx.font = '700 26px Cinzel, serif';
      cx.fillText(String(val), W - 120, y);
    });

    cx.textAlign = 'center';
    cx.fillStyle = '#9A93A8';
    cx.font = '500 20px "Be Vietnam Pro", sans-serif';
    cx.fillText('IB ZALO SUPPORT: 0833370470  ·  THIENGLOWUP', W / 2, 1280);

    var a = document.createElement('a');
    a.download = 'ThienGlowup-ThongKe-' + lastReport.overall + '.png';
    a.href = c.toDataURL('image/png');
    a.click();
    toast('Đã tải xuống ảnh thống kê ThienGlowup!');
  }

  /* ---------- EVENTS ---------- */
  $$('.stage-tabs .tab').forEach(function (t) {
    t.addEventListener('click', function () { setMode(t.dataset.mode); });
  });
  btnCamera.addEventListener('click', function () {
    isLocked = false;
    setMode('camera');
  });
  btnSwitchCam.addEventListener('click', function () {
    currentFacing = (currentFacing === 'user') ? 'environment' : 'user';
    openCamera();
  });
  cameraSelect.addEventListener('change', function () {
    if (cameraSelect.value) openCamera(cameraSelect.value);
  });
  btnScan.addEventListener('click', scan);
  fileInput.addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) loadFile(e.target.files[0]);
    e.target.value = '';
  });
  btnDots.addEventListener('click', function () {
    showDots = !showDots;
    btnDots.textContent = showDots ? 'Ẩn chấm' : 'Hiện chấm';
    redraw();
  });
  $('#btnShare').addEventListener('click', downloadStatCard);
  $('#heroCamera').addEventListener('click', function () {
    location.hash = '#scanner';
    setMode('camera');
  });
  $('#heroUpload').addEventListener('click', function () {
    location.hash = '#scanner';
    fileInput.click();
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    frame.addEventListener(ev, function (e) { e.preventDefault(); frame.style.borderColor = 'var(--cyan)'; });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    frame.addEventListener(ev, function (e) { e.preventDefault(); frame.style.borderColor = ''; });
  });
  frame.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
  });

  $$('.rm-tabs .tab').forEach(function (t) {
    t.addEventListener('click', function () {
      $$('.rm-tabs .tab').forEach(function (x) { x.classList.remove('active'); });
      t.classList.add('active');
      $$('.rm-panel').forEach(function (p) { p.classList.remove('active'); });
      var panel = $('#rm-' + t.dataset.rm);
      if (panel) panel.classList.add('active');
    });
  });

  var burger = $('#navBurger'), links = $('.nav-links');
  if (burger) burger.addEventListener('click', function () { links.classList.toggle('open'); });
  $$('.nav-links a').forEach(function (a) { a.addEventListener('click', function () { links.classList.remove('open'); }); });

  engine.init();
  setMode('camera');
})();
