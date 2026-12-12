if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./derslik-sw.js', { updateViaCache: 'none' }).catch(() => {});
}
