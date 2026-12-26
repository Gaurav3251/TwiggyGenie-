export function Footer({ className = "" }: { className?: string }) {
  return (
    <footer className={`mt-auto flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-mute sm:justify-between ${className}`}>
      <p>© {new Date().getFullYear()} Twiggy Genie. All rights reserved.</p>
      <p>
        Developed by{" "}
        <a href="https://github.com/Gaurav3251" target="_blank" rel="noopener noreferrer" className="link">GauravDT</a>
      </p>
    </footer>
  );
}
