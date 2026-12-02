// API Configuration for FrokaMC.uz
const CONFIG = {
  // If running on backend origin, use relative /api, else fallback to localhost:5000
  API_BASE_URL: (window.location.protocol.startsWith('http') && window.location.port === '5000') 
    ? '/api' 
    : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' 
        ? 'http://localhost:5000/api' 
        : '/api'),
  SERVER_IP: 'play.frokamc.uz',
  TELEGRAM_DONATE: 'https://t.me/FrokaMC',
  TELEGRAM_CHANNEL: 'https://t.me/FrokaMC',
  DISCORD_URL: 'https://discord.gg/frokamc'
};

// Skin Avatar Helper via mc-heads
function getSkinAvatarUrl(nickname, size = 64) {
  if (!nickname || !nickname.trim()) {
    return 'https://mc-heads.net/avatar/steve/' + size;
  }
  return `https://mc-heads.net/avatar/${encodeURIComponent(nickname.trim())}/${size}`;
}

// Full body 3D skin render
function getSkinBodyUrl(nickname) {
  if (!nickname || !nickname.trim()) {
    return 'https://mc-heads.net/body/steve/right';
  }
  return `https://mc-heads.net/body/${encodeURIComponent(nickname.trim())}/right`;
}

// Toast Notification Manager
function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  let icon = 'ℹ️';
  if (type === 'success') icon = '✅';
  if (type === 'error') icon = '❌';

  toast.innerHTML = `<span class="text-base">${icon}</span><div class="flex-1">${message}</div>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-20px)';
    toast.style.transition = 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)';
    setTimeout(() => toast.remove(), 350);
  }, 4200);
}
