export function createBackdrop(host: HTMLElement) {
  return {
    update(variant: 'reef' | 'light' | 'dark' = 'reef') {
      const styles = getComputedStyle(host);
      const surface = variant === 'light' ? '#f3f7fa' : variant === 'dark' ? '#111827' : styles.getPropertyValue('--theme-bg-main').trim() || '#0b1220';
      const glow = variant === 'light' ? '#ffffff' : variant === 'dark' ? '#263244' : styles.getPropertyValue('--theme-bg-surface').trim() || '#17243b';
      host.style.backgroundColor = surface;
      host.style.backgroundImage = `radial-gradient(ellipse at 50% 39%, ${glow} 0%, ${surface} 78%), radial-gradient(ellipse at 50% 100%, rgba(73, 205, 235, 0.08), transparent 48%)`;
      host.style.backgroundSize = 'auto, auto';
      host.style.backgroundPosition = 'center';
    },
  };
}
