export default function BrandLogo({ className = 'h-10' }) {
  return (
    <img
      src="/logo.png"
      alt="HablaChat"
      className={`block w-auto max-w-none object-contain ${className}`}
    />
  );
}
