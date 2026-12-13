export default function BrandLogo({ className = 'h-10' }) {
  return (
    <img
      src="/site/full/logo-rose-gold.png"
      alt="HablaChat"
      className={`block w-auto max-w-none object-contain ${className}`}
    />
  );
}
