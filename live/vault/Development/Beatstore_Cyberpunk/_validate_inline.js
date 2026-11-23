
(() => {
  'use strict';

  const beats = [
    { id: 1, title: 'Neon Genesis', producer: 'Lunar', price: '$25', genre: 'Synthwave', bpm: 128 },
    { id: 2, title: 'Digital Rain', producer: 'Matrix', price: '$30', genre: 'Glitch Hop', bpm: 140 },
    { id: 3, title: 'Circuit Heart', producer: 'Neon', price: '$28', genre: 'Drum & Bass', bpm: 174 },
    { id: 4, title: 'Void Runner', producer: 'Orbit', price: '$35', genre: 'Techno', bpm: 126 },
    { id: 5, title: 'Glitch City', producer: 'Static', price: '$22', genre: 'Experimental', bpm: 115 },
    { id: 6, title: 'Midnight Drive', producer: 'Velocity', price: '$26', genre: 'Chillhop', bpm: 92 }
  ];

  const grid = document.getElementById('beats-grid');
  const cartOverlay = document.getElementById('cart-overlay');
  const cartItems = document.getElementById('cart-items');
  const cartTotal = document.getElementById('cart-total');
  const checkoutMessage = document.getElementById('checkout-message');
  const previewModal = document.getElementById('preview-modal');
  const previewTitle = document.getElementById('preview-title');
  const previewStatus = document.getElementById('preview-status');
  const previewVisualizer = document.getElementById('preview-visualizer');
  const contactStatus = document.getElementById('contact-status');

  const cart = [];
  let audioContext = null;
  let activeNodes = [];
  let previewTimer = null;

  function priceNumber(price) {
    return Number(String(price).replace(/[^0-9.]/g, '')) || 0;
  }

  function renderBeats() {
    grid.innerHTML = beats.map((beat) => {
      const label = beat.id <= 2 ? '<span class="tag new">NEW</span>' : '<span class="tag">FEATURED</span>';
      return '<article class="beat-card">' +
        label +
        '<div class="cover-art cover-art-' + beat.id + '" role="img" aria-label="Abstract neon artwork for ' + beat.title + '">' +
          '<span class="cover-number">0' + beat.id + '</span>' +
          '<span class="cover-symbol" aria-hidden="true">?</span>' +
          '<span class="cover-caption">NEON//VAULT</span>' +
        '</div>' +
        '<h3>' + beat.title + '</h3>' +
        '<p class="producer">Produced by ' + beat.producer + '</p>' +
        '<div class="meta"><span class="genre">' + beat.genre + '</span><span class="bpm">' + beat.bpm + ' BPM</span></div>' +
        '<div class="beat-actions">' +
          '<span class="price">' + beat.price + '</span>' +
          '<div class="beat-buttons">' +
            '<button class="action-btn preview-btn" type="button" data-action="preview" data-id="' + beat.id + '">PREVIEW</button>' +
            '<button class="action-btn cart-btn" type="button" data-action="cart" data-id="' + beat.id + '">ADD TO CART</button>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function stopDemoPreview(updateStatus) {
    if (previewTimer) {
      window.clearTimeout(previewTimer);
      previewTimer = null;
    }
    if (audioContext) {
      const now = audioContext.currentTime;
      activeNodes.forEach((node) => {
        try {
          node.gain.gain.cancelScheduledValues(now);
          node.gain.gain.setTargetAtTime(0.0001, now, 0.025);
          node.oscillator.stop(now + 0.12);
        } catch (_) {
          // An oscillator may already have reached its scheduled stop time.
        }
      });
    }
    activeNodes = [];
    previewVisualizer.classList.remove('playing');
    if (updateStatus !== false) {
      previewStatus.textContent = 'Preview stopped. This was a synthesized browser demo.';
    }
  }

  async function playDemoPreview(beat) {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    previewModal.classList.add('active');
    previewTitle.textContent = beat.title + ' ? ' + beat.bpm + ' BPM';

    if (!AudioContextConstructor) {
      previewStatus.textContent = 'Web Audio is not supported in this browser.';
      return;
    }

    try {
      if (!audioContext) {
        audioContext = new AudioContextConstructor();
      }
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }
      stopDemoPreview(false);

      const roots = [110, 123.47, 130.81, 146.83, 164.81, 174.61];
      const scale = [1, 1.25, 1.5, 2, 1.5, 1.25, 1, 0.75];
      const root = roots[(beat.id - 1) % roots.length];
      const halfBeat = 60 / Number(beat.bpm) / 2;
      const startAt = audioContext.currentTime + 0.05;

      for (let i = 0; i < 16; i += 1) {
        const start = startAt + i * halfBeat;
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = beat.id % 2 === 0 ? 'sine' : 'triangle';
        oscillator.frequency.setValueAtTime(root * scale[i % scale.length], start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.045, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + halfBeat * 0.82);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + halfBeat * 0.9);
        activeNodes.push({ oscillator: oscillator, gain: gain });
      }

      previewStatus.textContent = 'Playing a synthesized demo preview ? this is not an actual beat recording.';
      previewVisualizer.classList.add('playing');
      previewTimer = window.setTimeout(() => {
        activeNodes = [];
        previewVisualizer.classList.remove('playing');
        previewStatus.textContent = 'Demo preview finished. No audio file was used.';
        previewTimer = null;
      }, 16 * halfBeat * 1000 + 400);
    } catch (error) {
      previewVisualizer.classList.remove('playing');
      previewStatus.textContent = 'Audio preview unavailable: ' + error.message;
    }
  }

  function renderCart() {
    if (cart.length === 0) {
      cartItems.innerHTML = '<p class="empty-cart">Your cart is empty.</p>';
      cartTotal.textContent = '$0';
      cartOverlay.classList.remove('active');
      return;
    }

    let total = 0;
    cartItems.innerHTML = cart.map((item, index) => {
      total += priceNumber(item.price) * item.qty;
      return '<div class="item">' +
        '<span>' + item.title + ' ? ' + item.qty + ' ? $' + (priceNumber(item.price) * item.qty) + '</span>' +
        '<button class="remove" type="button" data-remove="' + index + '">REMOVE</button>' +
      '</div>';
    }).join('');
    cartTotal.textContent = '$' + total;
    cartOverlay.classList.add('active');
  }

  function addToCart(beat) {
    const existing = cart.find((item) => item.id === beat.id);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({ id: beat.id, title: beat.title, price: beat.price, qty: 1 });
    }
    checkoutMessage.textContent = 'Demo cart only ? no payment is processed.';
    renderCart();
  }

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const beat = beats.find((item) => item.id === Number(button.dataset.id));
    if (!beat) return;
    if (button.dataset.action === 'preview') {
      playDemoPreview(beat);
    } else if (button.dataset.action === 'cart') {
      addToCart(beat);
    }
  });

  cartItems.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-remove]');
    if (!button) return;
    cart.splice(Number(button.dataset.remove), 1);
    renderCart();
  });

  document.getElementById('checkout-btn').addEventListener('click', () => {
    checkoutMessage.textContent = cart.length
      ? 'Demo checkout only. No payment was taken and no order was placed.'
      : 'Add a beat to your cart first.';
  });

  document.getElementById('cart-close').addEventListener('click', () => {
    cartOverlay.classList.remove('active');
  });

  document.getElementById('preview-close').addEventListener('click', () => {
    stopDemoPreview(false);
    previewModal.classList.remove('active');
  });

  document.getElementById('preview-stop').addEventListener('click', () => {
    stopDemoPreview(true);
  });

  previewModal.addEventListener('click', (event) => {
    if (event.target === previewModal) {
      stopDemoPreview(false);
      previewModal.classList.remove('active');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      cartOverlay.classList.remove('active');
      previewModal.classList.remove('active');
      stopDemoPreview(false);
    }
  });

  document.getElementById('contact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    contactStatus.textContent = 'Demo only: your message was not sent or stored. Connect a contact service to receive enquiries.';
    event.currentTarget.reset();
  });

  renderBeats();
  renderCart();
})();
