// Editor page: webcam or uploaded image + overlay picker. The browser only
// sends the raw photo (as a 640x480 PNG) and the overlay id; the server merges them.
(function () {
  'use strict';

  var WIDTH = 640;
  var HEIGHT = 480;
  var MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

  var csrfToken = document.querySelector('meta[name="csrf-token"]').getAttribute('content');
  var video = document.getElementById('video');
  var uploaded = document.getElementById('uploaded');
  var preview = document.getElementById('overlay-preview');
  var stageMessage = document.getElementById('stage-message');
  var captureBtn = document.getElementById('capture');
  var uploadInput = document.getElementById('upload');
  var useWebcamBtn = document.getElementById('use-webcam');
  var statusEl = document.getElementById('status');
  var thumbs = document.getElementById('thumbs');
  var noThumbs = document.getElementById('no-thumbs');
  var canvas = document.getElementById('canvas');
  var ctx = canvas.getContext('2d');
  var gifBtn = document.getElementById('record-gif');
  var gifCanvas = document.getElementById('gif-canvas');
  var gifCtx = gifCanvas.getContext('2d');
  var GIF_FRAMES = 12;
  var GIF_INTERVAL_MS = 150;

  var source = null; // 'webcam' | 'upload' | null
  var webcamReady = false;
  var busy = false;

  function setStatus(text, isError) {
    statusEl.textContent = text;
    statusEl.className = 'status' + (isError ? ' status-error' : '');
  }

  function selectedOverlay() {
    return document.querySelector('input[name="overlay"]:checked');
  }

  function refreshButton() {
    captureBtn.disabled = busy || !selectedOverlay() || !source;
    gifBtn.disabled = busy || !selectedOverlay() || source !== 'webcam';
    gifBtn.title = source === 'webcam' ? '' : 'Animated GIFs need the webcam';
    captureBtn.textContent = source === 'upload' ? 'Create picture' : 'Take picture';
  }

  function showStageMessage(text) {
    stageMessage.textContent = text;
    stageMessage.hidden = !text;
  }

  // --- Webcam ---------------------------------------------------------------

  function useWebcam() {
    uploaded.hidden = true;
    uploaded.removeAttribute('src');
    useWebcamBtn.hidden = true;
    if (webcamReady) {
      video.hidden = false;
      source = 'webcam';
      showStageMessage('');
    } else {
      source = null;
      video.hidden = true;
      showStageMessage('No webcam available. Upload an image instead.');
    }
    refreshButton();
  }

  // Older browsers (Chrome < 53) only have the prefixed callback API.
  function getUserMedia(constraints) {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      return navigator.mediaDevices.getUserMedia(constraints);
    }
    var legacy = navigator.getUserMedia || navigator.webkitGetUserMedia || navigator.mozGetUserMedia;
    if (!legacy) return Promise.reject(new Error('unsupported'));
    return new Promise(function (resolve, reject) { legacy.call(navigator, constraints, resolve, reject); });
  }

  function attachStream(stream) {
    if ('srcObject' in video) video.srcObject = stream;
    else video.src = URL.createObjectURL(stream);
  }

  function startWebcam() {
    getUserMedia({ video: true, audio: false })
      .then(function (stream) {
        attachStream(stream);
        video.onloadedmetadata = function () {
          webcamReady = true;
          if (source !== 'upload') useWebcam();
        };
      })
      .catch(function () {
        webcamReady = false;
        if (source !== 'upload') useWebcam();
      });
  }

  // --- Upload fallback --------------------------------------------------------

  uploadInput.addEventListener('change', function () {
    var file = uploadInput.files && uploadInput.files[0];
    uploadInput.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      setStatus('Please choose a PNG, JPEG, WebP or GIF image.', true);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setStatus('That image is too large (10 MB max).', true);
      return;
    }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      uploaded.onload = function () { URL.revokeObjectURL(url); };
      uploaded.src = url;
      uploaded.hidden = false;
      video.hidden = true;
      useWebcamBtn.hidden = !webcamReady;
      source = 'upload';
      showStageMessage('');
      setStatus('');
      refreshButton();
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      setStatus('This file could not be read as an image.', true);
    };
    img.src = url;
  });

  useWebcamBtn.addEventListener('click', useWebcam);

  // --- Overlay picker ---------------------------------------------------------

  Array.prototype.forEach.call(document.querySelectorAll('input[name="overlay"]'), function (input) {
    input.addEventListener('change', function () {
      preview.src = input.getAttribute('data-url');
      preview.hidden = false;
      refreshButton();
    });
  });

  // --- Capture ----------------------------------------------------------------

  // canvas.toBlob is missing in Chrome < 50: fall back to a data URL.
  function canvasToBlob(callback, target) {
    var c = target || canvas;
    if (c.toBlob) {
      c.toBlob(callback, 'image/png');
      return;
    }
    var bytes = atob(c.toDataURL('image/png').split(',')[1]);
    var array = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
    callback(new Blob([array], { type: 'image/png' }));
  }

  // Draws the source onto the 640x480 canvas, cropped to fill ("cover").
  function drawCover(el, srcW, srcH, mirror, target, targetW, targetH) {
    var c = target || ctx;
    var W = targetW || WIDTH;
    var H = targetH || HEIGHT;
    var scale = Math.max(W / srcW, H / srcH);
    var w = srcW * scale;
    var h = srcH * scale;
    c.save();
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    if (mirror) {
      c.translate(W, 0);
      c.scale(-1, 1);
    }
    c.drawImage(el, (W - w) / 2, (H - h) / 2, w, h);
    c.restore();
  }

  captureBtn.addEventListener('click', function () {
    var overlay = selectedOverlay();
    if (!overlay || !source || busy) return;

    if (source === 'webcam') drawCover(video, video.videoWidth, video.videoHeight, true);
    else drawCover(uploaded, uploaded.naturalWidth, uploaded.naturalHeight, false);

    busy = true;
    refreshButton();
    setStatus('Creating your picture…');

    canvasToBlob(function (blob) {
      if (!blob) {
        busy = false;
        refreshButton();
        setStatus('Could not capture the picture. Try again.', true);
        return;
      }
      var form = new FormData();
      form.append('overlay', overlay.value);
      form.append('photo', blob, 'photo.png');

      fetch('/api/images', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrfToken, Accept: 'application/json' },
        body: form,
        credentials: 'same-origin',
      })
        .then(function (res) {
          return res.json().then(function (data) { return { ok: res.ok, data: data }; });
        })
        .then(function (result) {
          if (!result.ok) throw new Error(result.data.error || 'Upload failed.');
          addThumb(result.data.image, true);
          setStatus('Saved! Your picture is now in the gallery.');
        })
        .catch(function (err) {
          setStatus(err.message || 'Something went wrong. Try again.', true);
        })
        .then(function () {
          busy = false;
          refreshButton();
        });
    });
  });

  // --- Animated GIF -------------------------------------------------------------

  gifBtn.addEventListener('click', function () {
    var overlay = selectedOverlay();
    if (!overlay || source !== 'webcam' || busy) return;
    busy = true;
    refreshButton();
    var blobs = [];
    var captured = 0;

    function grab() {
      drawCover(video, video.videoWidth, video.videoHeight, true, gifCtx, 320, 240);
      captured += 1;
      setStatus('Recording GIF… ' + captured + '/' + GIF_FRAMES);
      var index = captured - 1;
      canvasToBlob(function (blob) {
        blobs[index] = blob;
        if (blobs.filter(Boolean).length === GIF_FRAMES) send();
      }, gifCanvas);
      if (captured < GIF_FRAMES) setTimeout(grab, GIF_INTERVAL_MS);
    }

    function send() {
      setStatus('Creating your GIF…');
      var form = new FormData();
      form.append('overlay', overlay.value);
      blobs.forEach(function (blob, i) { form.append('frames', blob, 'frame' + i + '.png'); });
      fetch('/api/images/gif', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrfToken, Accept: 'application/json' },
        body: form,
        credentials: 'same-origin',
      })
        .then(function (res) {
          return res.json().then(function (data) { return { ok: res.ok, data: data }; });
        })
        .then(function (result) {
          if (!result.ok) throw new Error(result.data.error || 'Upload failed.');
          addThumb(result.data.image, true);
          setStatus('Saved! Your GIF is now in the gallery.');
        })
        .catch(function (err) {
          setStatus(err.message || 'Something went wrong. Try again.', true);
        })
        .then(function () {
          busy = false;
          refreshButton();
        });
    }

    grab();
  });

  // --- Thumbnails ---------------------------------------------------------------

  function addThumb(image, prepend) {
    var li = document.createElement('li');
    li.className = 'thumb';
    li.setAttribute('data-id', String(image.id));
    var img = document.createElement('img');
    img.src = image.url;
    img.alt = 'Your picture';
    img.width = 640;
    img.height = 480;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'thumb-delete';
    btn.setAttribute('data-id', String(image.id));
    btn.textContent = 'Delete';
    li.appendChild(img);
    if (/\.gif$/.test(image.url)) {
      var badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'GIF';
      li.appendChild(badge);
    }
    li.appendChild(btn);
    if (prepend && thumbs.firstChild) thumbs.insertBefore(li, thumbs.firstChild);
    else thumbs.appendChild(li);
    noThumbs.hidden = true;
  }

  // Two-step delete: first click asks, second click deletes.
  thumbs.addEventListener('click', function (event) {
    var btn = event.target.closest('.thumb-delete');
    if (!btn) return;
    if (!btn.classList.contains('confirm')) {
      btn.classList.add('confirm');
      btn.textContent = 'Really delete?';
      setTimeout(function () {
        btn.classList.remove('confirm');
        btn.textContent = 'Delete';
      }, 3000);
      return;
    }
    btn.disabled = true;
    fetch('/api/images/' + encodeURIComponent(btn.getAttribute('data-id')) + '/delete', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken, Accept: 'application/json' },
      credentials: 'same-origin',
    })
      .then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, data: data }; });
      })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.error || 'Delete failed.');
        var li = btn.closest('.thumb');
        li.parentNode.removeChild(li);
        if (!thumbs.children.length) noThumbs.hidden = false;
        setStatus('Picture deleted.');
      })
      .catch(function (err) {
        btn.disabled = false;
        setStatus(err.message || 'Delete failed.', true);
      });
  });

  refreshButton();
  startWebcam();
})();
