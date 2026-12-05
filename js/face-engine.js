/* ============================================================
   THIENGLOWUP (HT GLOWUP) — FaceMesh 468 + 15 Mốc Giải Phẫu Chính v2
   - Khắc phục lệch toạ độ object-fit: contain / cover giữa ảnh & canvas
   - Khoá phạm vi kéo thả 15 điểm mốc nằm gọn bên trong vùng khuôn mặt
   ============================================================ */
(function () {
  'use strict';

  var ANATOMY_15 = [
    { key: 'FOREHEAD',   idx: 10,  label: 'Trán',       color: '#FCE4A6' },
    { key: 'GLABELLA',   idx: 9,   label: 'Ấn đường',   color: '#FCE4A6' },
    { key: 'EYE_OUT_L',  idx: 33,  label: 'Đuôi mắt T', color: '#5FE3F2' },
    { key: 'EYE_IN_L',   idx: 133, label: 'Khóe mắt T', color: '#5FE3F2' },
    { key: 'EYE_IN_R',   idx: 362, label: 'Khóe mắt P', color: '#5FE3F2' },
    { key: 'EYE_OUT_R',  idx: 263, label: 'Đuôi mắt P', color: '#5FE3F2' },
    { key: 'NOSE_TIP',   idx: 4,   label: 'Chóp mũi',   color: '#C9B0FF' },
    { key: 'SUBNASALE',  idx: 2,   label: 'Chân mũi',   color: '#C9B0FF' },
    { key: 'LIP_TOP',    idx: 13,  label: 'Môi trên',   color: '#FF9E7D' },
    { key: 'LIP_BOT',    idx: 14,  label: 'Môi dưới',   color: '#FF9E7D' },
    { key: 'LIP_L',      idx: 61,  label: 'Khóe môi T', color: '#FF9E7D' },
    { key: 'LIP_R',      idx: 291, label: 'Khóe môi P', color: '#FF9E7D' },
    { key: 'JAW_L',      idx: 172, label: 'Góc hàm T',  color: '#E9C46A' },
    { key: 'JAW_R',      idx: 397, label: 'Góc hàm P',  color: '#E9C46A' },
    { key: 'CHIN',       idx: 152, label: 'Đỉnh cằm',   color: '#E9C46A' }
  ];

  var I = {
    FOREHEAD: 10, GLABELLA: 9, NASION: 6, SUBNASALE: 2, NOSE_TIP: 4,
    CHEEK_L: 234, CHEEK_R: 454, JAW_L: 172, JAW_R: 397, CHIN: 152,
    EYE_OUT_L: 33, EYE_IN_L: 133, EYE_IN_R: 362, EYE_OUT_R: 263,
    LIP_L: 61, LIP_R: 291, LIP_TOP: 13, LIP_BOT: 14
  };

  function D(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function bell(v, ideal, tol) { return 100 * Math.exp(-((v - ideal) * (v - ideal)) / (2 * tol * tol)); }
  function r0(v) { return Math.round(clamp(v, 35, 99)); }

  function extract15(lm) {
    var pts = {};
    ANATOMY_15.forEach(function (item) {
      var p = lm[item.idx];
      if (p) {
        pts[item.key] = { x: p.x, y: p.y, z: p.z || 0, label: item.label, color: item.color, idx: item.idx };
      }
    });
    return pts;
  }

  /* Tính vùng hộp bao khuôn mặt (Face Bounding Box) chuẩn hoá [0..1] để khoá điểm kéo thả */
  function getFaceBounds(lm) {
    if (!lm || !lm.length) return { minX: 0.15, maxX: 0.85, minY: 0.10, maxY: 0.90 };
    var minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (var i = 0; i < lm.length; i++) {
      var p = lm[i];
      if (!p) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    var padX = (maxX - minX) * 0.05;
    var padY = (maxY - minY) * 0.05;
    return {
      minX: clamp(minX - padX, 0.02, 0.98),
      maxX: clamp(maxX + padX, 0.02, 0.98),
      minY: clamp(minY - padY, 0.02, 0.98),
      maxY: clamp(maxY + padY, 0.02, 0.98)
    };
  }

  function measure(lm, custom15, W, H) {
    function getPt(key, idx) {
      if (custom15 && custom15[key]) return { x: custom15[key].x * W, y: custom15[key].y * H };
      var p = lm[idx];
      return p ? { x: p.x * W, y: p.y * H } : { x: W / 2, y: H / 2 };
    }

    var pForehead  = getPt('FOREHEAD', I.FOREHEAD);
    var pGlabella  = getPt('GLABELLA', I.GLABELLA);
    var pChin      = getPt('CHIN', I.CHIN);
    var pSubnasale = getPt('SUBNASALE', I.SUBNASALE);
    var pNoseTip   = getPt('NOSE_TIP', I.NOSE_TIP);
    var pLipTop    = getPt('LIP_TOP', I.LIP_TOP);
    var pLipBot    = getPt('LIP_BOT', I.LIP_BOT);
    var pLipL      = getPt('LIP_L', I.LIP_L);
    var pLipR      = getPt('LIP_R', I.LIP_R);
    var pJawL      = getPt('JAW_L', I.JAW_L);
    var pJawR      = getPt('JAW_R', I.JAW_R);
    var pEyeOutL   = getPt('EYE_OUT_L', I.EYE_OUT_L);
    var pEyeInL    = getPt('EYE_IN_L', I.EYE_IN_L);
    var pEyeInR    = getPt('EYE_IN_R', I.EYE_IN_R);
    var pEyeOutR   = getPt('EYE_OUT_R', I.EYE_OUT_R);

    var pCheekL = lm[I.CHEEK_L] ? { x: lm[I.CHEEK_L].x * W, y: lm[I.CHEEK_L].y * H } : { x: pJawL.x - 12, y: (pGlabella.y + pSubnasale.y) / 2 };
    var pCheekR = lm[I.CHEEK_R] ? { x: lm[I.CHEEK_R].x * W, y: lm[I.CHEEK_R].y * H } : { x: pJawR.x + 12, y: (pGlabella.y + pSubnasale.y) / 2 };

    var faceH = Math.max(10, D(pForehead, pChin));
    var faceW = Math.max(10, D(pCheekL, pCheekR));
    var centerX = (pEyeOutL.x + pEyeOutR.x) / 2;

    var noseLenRatio = D(pGlabella, pSubnasale) / faceH;
    var mouthW = D(pLipL, pLipR);
    var mouthRatio = mouthW / Math.max(1, faceW * 0.42);
    var philtrum = D(pSubnasale, pLipTop);
    var chinLip = D(pLipBot, pChin);
    var lowerThirdBalance = philtrum / Math.max(1, chinLip);
    var noseCenterErr = Math.abs(pNoseTip.x - centerX) / faceW;
    var elineScore = r0(
      0.32 * bell(noseLenRatio, 0.31, 0.06) +
      0.28 * bell(mouthRatio, 1.0, 0.22) +
      0.22 * bell(lowerThirdBalance, 0.50, 0.16) +
      0.18 * bell(noseCenterErr, 0, 0.025)
    );

    var jawWidthRatio = D(pJawL, pJawR) / faceW;
    var jawMid = mid(pJawL, pJawR);
    var chinDropRatio = D(pChin, jawMid) / faceH;
    var jawSymErr = Math.abs(pJawL.y - pJawR.y) / faceH;
    var jawCenterErr = Math.abs(((pJawL.x + pJawR.x) / 2) - pChin.x) / faceW;
    var jawScore = r0(
      0.34 * bell(jawWidthRatio, 0.79, 0.13) +
      0.28 * bell(chinDropRatio, 0.22, 0.055) +
      0.20 * bell(jawSymErr, 0, 0.025) +
      0.18 * bell(jawCenterErr, 0, 0.025)
    );

    var innerDist = D(pEyeInL, pEyeInR) / faceW;
    var eyeLenL = D(pEyeOutL, pEyeInL);
    var eyeLenR = D(pEyeOutR, pEyeInR);
    var avgEyeLen = (eyeLenL + eyeLenR) / 2 / faceW;
    var eyeSymY = Math.abs(((pEyeOutL.y + pEyeInL.y) / 2) - ((pEyeOutR.y + pEyeInR.y) / 2)) / faceH;
    var eyeLenDiff = Math.abs(eyeLenL - eyeLenR) / Math.max(1, (eyeLenL + eyeLenR) / 2);
    var eyesScore = r0(
      0.34 * bell(innerDist, 0.31, 0.055) +
      0.28 * bell(avgEyeLen, 0.235, 0.04) +
      0.20 * bell(eyeSymY, 0, 0.02) +
      0.18 * bell(eyeLenDiff, 0, 0.08)
    );

    var t1 = D(pForehead, pGlabella);
    var t2 = D(pGlabella, pSubnasale);
    var t3 = D(pSubnasale, pChin);
    var sumT = Math.max(1, t1 + t2 + t3);
    var thirdsDev = Math.abs(t1 / sumT - 1 / 3) + Math.abs(t2 / sumT - 1 / 3) + Math.abs(t3 / sumT - 1 / 3);
    var thirdsBalance = clamp(100 - thirdsDev * 260, 35, 100);
    var whRatio = faceH / faceW;
    var goldenWH = bell(whRatio, 1.46, 0.18);
    var symmetryScore = r0(0.55 * thirdsBalance + 0.45 * goldenWH);

    var overall = r0(
      elineScore * 0.24 +
      jawScore * 0.27 +
      eyesScore * 0.24 +
      symmetryScore * 0.25
    );

    var gap = Math.max(0, 82 - elineScore) + Math.max(0, 82 - jawScore) + Math.max(0, 82 - eyesScore) + Math.max(0, 82 - symmetryScore);
    var potential = Math.round(clamp(overall + 6 + gap * 0.16, overall + 3, 97));

    var tier = overall >= 88 ? 'S+' : overall >= 82 ? 'S' : overall >= 76 ? 'A'
             : overall >= 70 ? 'B' : overall >= 62 ? 'MTN' : 'C';
    var type = whRatio > 1.62 ? 'Long Fit' : jawWidthRatio < 0.72 ? 'V-Line' : jawWidthRatio > 0.86 ? 'Square Jaw' : 'Clean Fit';

    return {
      overall: overall,
      potential: potential,
      groups: { eline: elineScore, jaw: jawScore, eyes: eyesScore, symmetry: symmetryScore },
      tier: tier,
      type: type,
      whRatio: whRatio
    };
  }

  var TIPS = {
    eline: {
      low: [
        'Tập Mewing chuẩn: đặt toàn bộ mặt lưỡi áp lên vòm miệng trên, khép môi và thở hoàn toàn bằng mũi để cải thiện góc mũi – môi E-Line.',
        'Giữ vùng mũi và nhân trung sạch sáng, dưỡng ẩm đều và chống nắng SPF 50 để sống mũi bắt sáng tự nhiên.',
        'Tránh thói quen thở bằng miệng khi ngủ hoặc mím môi căng thẳng kéo dài.'
      ],
      mid: [
        'Tỷ lệ mũi và môi khá hài hoà: duy trì thở mũi và kiểm soát độ ẩm môi để đường E-Line mềm mại.',
        'Chọn kiểu tóc có độ phồng nhẹ ở đỉnh đầu để tạo cảm giác sống mũi thanh thoát hơn.'
      ],
      good: [
        'Đường E-Line mũi – môi – cằm đạt tỷ lệ chuẩn mực: giữ thói quen chống nắng vùng sống mũi.',
        'Duy trì chăm sóc da đơn giản, tránh tác động lực mạnh lên sụn mũi.'
      ]
    },
    jaw: {
      low: [
        'Hạ tỷ lệ mỡ cơ thể về mức 12–15% qua thâm hụt nhẹ 300 kcal/ngày để làm lộ rõ đường viền xương hàm.',
        'Thực hành bài tập Chin Tuck (3 hiệp × 15 lần/ngày) giúp đưa trục cổ thẳng và loại bỏ nọng cằm.',
        'Nhai đều thức ăn cả hai bên hàm để cơ cắn phát triển cân đối trái – phải.'
      ],
      mid: [
        'Góc hàm ở mức khá: bổ sung các bài tập thân trên (hít xà, đẩy vai) giúp mở rộng khung vai tạo hiệu ứng mặt V-Line.',
        'Massage dẫn lưu bạch huyết dọc xương hàm mỗi sáng 3 phút để giảm tích nước.'
      ],
      good: [
        'Cấu trúc cằm và góc hàm sắc nét: duy trì mức mỡ cơ thể ổn định và ngủ đủ giấc.',
        'Thoa kem chống nắng cả vùng cổ và dưới hàm để giữ độ săn chắc lâu dài.'
      ]
    },
    eyes: {
      low: [
        'Ngủ đủ 7.5–8 tiếng trước 23:00 và chườm lạnh 2 phút buổi sáng để giảm sưng bọng, cân bằng độ mở hai mắt.',
        'Tỉa gọn phần đuôi chân mày để tạo đường nét sắc sảo, nâng nhẹ trục mắt.',
        'Áp dụng quy tắc 20-20-20 khi dùng máy tính/điện thoại để hạn chế mỏi cơ nâng mi.'
      ],
      mid: [
        'Vùng mắt cân đối ổn định: kết hợp serum Caffeine hoặc dưỡng ẩm mắt vào buổi tối.',
        'Giữ ánh nhìn tự nhiên, thả lỏng cơ trán khi giao tiếp hoặc chụp ảnh.'
      ],
      good: [
        'Khoảng cách và trục đối xứng hai mắt đạt chuẩn: duy trì lịch sinh hoạt điều độ.',
        'Bảo vệ vùng da quanh mắt bằng kính râm khi ra nắng gắt.'
      ]
    },
    symmetry: {
      low: [
        'Cân chỉnh lại tỷ lệ 3 tầng mặt bằng kiểu tóc: nếu trán cao hãy để mái rủ nhẹ; nếu trán ngắn hãy vuốt tạo độ phồng.',
        'Tránh nằm nghiêng cố định một bên mặt khi ngủ và bỏ thói quen chống cằm một tay.',
        'Tập giãn cơ thang và điều chỉnh tư thế vai cân bằng hai bên.'
      ],
      mid: [
        'Tỷ lệ 3 tầng mặt (Trán – Giữa – Dưới) tương đối đều: tập trung cải thiện nhóm điểm thấp nhất để nâng tổng thể.',
        'Uống đủ 2.5–3 lít nước/ngày giúp gương mặt tươi tắn, cân đối.'
      ],
      good: [
        'Tỷ lệ 3 tầng mặt tiệm cận chuẩn vàng 1:1:1 và độ đối xứng cao.',
        'Giữ phong độ tập luyện, dinh dưỡng và giấc ngủ hiện tại.'
      ]
    }
  };

  function tipsFor(key, score) {
    var band = score < 64 ? 'low' : score < 76 ? 'mid' : 'good';
    return { band: band, items: TIPS[key][band] || [] };
  }

  /* Vẽ lưới & 15 điểm mốc chính xác trong hình chữ nhật hiển thị thực tế (box = {x, y, w, h}) */
  function drawOverlay(ctx, lm, custom15, W, H, opt) {
    opt = opt || {};
    ctx.clearRect(0, 0, W, H);
    if (!lm && !custom15) return;
    var dpr = opt.dpr || 1;
    var box = opt.box || { x: 0, y: 0, w: W, h: H };

    function toX(nx) { return box.x + nx * box.w; }
    function toY(ny) { return box.y + ny * box.h; }

    if (opt.dots !== false) {
      /* Vẽ khung giới hạn khuôn mặt mờ để người dùng biết phạm vi tinh chỉnh */
      if (lm && lm.length) {
        var b = getFaceBounds(lm);
        ctx.save();
        ctx.strokeStyle = 'rgba(95, 227, 242, 0.22)';
        ctx.lineWidth = 1 * dpr;
        ctx.setLineDash([5 * dpr, 5 * dpr]);
        ctx.strokeRect(toX(b.minX), toY(b.minY), (b.maxX - b.minX) * box.w, (b.maxY - b.minY) * box.h);
        ctx.restore();

        ctx.fillStyle = 'rgba(201, 176, 255, 0.36)';
        for (var i = 0; i < lm.length; i++) {
          var pt = lm[i];
          if (!pt) continue;
          ctx.beginPath();
          ctx.arc(toX(pt.x), toY(pt.y), 1.0 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (custom15 && custom15.FOREHEAD && custom15.CHIN) {
        ctx.save();
        ctx.strokeStyle = 'rgba(233, 196, 106, 0.55)';
        ctx.lineWidth = 1.2 * dpr;
        ctx.setLineDash([4 * dpr, 4 * dpr]);

        ctx.beginPath();
        ctx.moveTo(toX(custom15.FOREHEAD.x), toY(custom15.FOREHEAD.y));
        ctx.lineTo(toX(custom15.CHIN.x), toY(custom15.CHIN.y));
        ctx.stroke();

        if (custom15.GLABELLA && custom15.SUBNASALE) {
          var span = box.w * 0.22;
          [custom15.GLABELLA, custom15.SUBNASALE].forEach(function (ref) {
            ctx.beginPath();
            ctx.moveTo(toX(ref.x) - span, toY(ref.y));
            ctx.lineTo(toX(ref.x) + span, toY(ref.y));
            ctx.stroke();
          });
        }

        if (custom15.JAW_L && custom15.JAW_R) {
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(95, 227, 242, 0.65)';
          ctx.beginPath();
          ctx.moveTo(toX(custom15.JAW_L.x), toY(custom15.JAW_L.y));
          ctx.lineTo(toX(custom15.CHIN.x), toY(custom15.CHIN.y));
          ctx.lineTo(toX(custom15.JAW_R.x), toY(custom15.JAW_R.y));
          ctx.stroke();
        }
        ctx.restore();
      }

      if (custom15) {
        ANATOMY_15.forEach(function (item) {
          var p = custom15[item.key];
          if (!p) return;
          var px = toX(p.x), py = toY(p.y);
          var isHover = opt.activeKey === item.key;

          ctx.beginPath();
          ctx.arc(px, py, (isHover ? 9.5 : 6) * dpr, 0, Math.PI * 2);
          ctx.fillStyle = isHover ? 'rgba(95, 227, 242, 0.38)' : 'rgba(233, 196, 106, 0.25)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(px, py, (isHover ? 4.4 : 3.2) * dpr, 0, Math.PI * 2);
          ctx.fillStyle = item.color;
          ctx.fill();
          ctx.lineWidth = 1.2 * dpr;
          ctx.strokeStyle = '#07060D';
          ctx.stroke();

          if (isHover) {
            ctx.font = '600 ' + Math.round(11 * dpr) + 'px "Be Vietnam Pro", sans-serif';
            ctx.fillStyle = '#FCE4A6';
            ctx.fillText(item.label, px + 8 * dpr, py - 6 * dpr);
          }
        });
      }
    }
  }

  function createEngine() {
    var fm = null, ready = false, initPromise = null;

    function init() {
      if (initPromise) return initPromise;
      initPromise = new Promise(function (resolve) {
        if (typeof window.FaceMesh !== 'function') { resolve(false); return; }
        var settled = false;
        var finish = function (ok) {
          if (!settled) { settled = true; clearTimeout(timer); ready = ok; resolve(ok); }
        };
        var timer = setTimeout(function () { finish(false); }, 15000);
        try {
          fm = new window.FaceMesh({
            locateFile: function (f) {
              return 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/' + f;
            }
          });
          fm.setOptions({
            maxNumFaces: 1,
            refineLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
          });
          fm.onResults(function () { finish(true); });
          var probe = document.createElement('canvas');
          probe.width = probe.height = 16;
          fm.send({ image: probe }).catch(function () { finish(false); });
        } catch (e) {
          finish(false);
        }
      });
      return initPromise;
    }

    function detect(source) {
      return init().then(function (ok) {
        if (!ok || !fm) return null;
        return new Promise(function (resolve) {
          var done = false;
          fm.onResults(function (res) {
            if (done) return;
            done = true;
            var lms = res && res.multiFaceLandmarks && res.multiFaceLandmarks[0];
            resolve(lms && lms.length ? lms : null);
          });
          fm.send({ image: source }).catch(function () {
            if (!done) { done = true; resolve(null); }
          });
        });
      });
    }

    return { init: init, detect: detect, isReady: function () { return ready; } };
  }

  window.HTFace = {
    create: createEngine,
    extract15: extract15,
    getFaceBounds: getFaceBounds,
    measure: measure,
    tipsFor: tipsFor,
    drawOverlay: drawOverlay,
    ANATOMY_15: ANATOMY_15,
    IDX: I
  };
})();
