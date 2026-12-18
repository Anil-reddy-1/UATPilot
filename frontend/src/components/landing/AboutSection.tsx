const DEVELOPERS = [
  {
    name: "A. Harshavardhan",
    initials: "AH",
    accent: "bg-[#0B1F16] text-[#86EFAC]",
  },
  {
    name: "Anill",
    initials: "AN",
    accent: "bg-[#1E6B47] text-white",
  },
  {
    name: "A.Rahul",
    initials: "AR",
    accent: "bg-[#163829] text-[#A7D7B8]",
  },
  {
    name: "G,Sriya",
    initials: "GS",
    accent: "bg-[#2C5E44] text-white",
  },
];

export function AboutSection() {
  return (
    <section id="about" className="bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1E6B47]">
            About Us
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#0B1F16] sm:text-4xl">
            Meet the Developers Behind UATPilot
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#42544B]">
            UATPilot is designed to simplify and modernize User Acceptance Testing through
            intelligent automation, seamless collaboration and AI-powered assistance.
          </p>
          <p className="mt-5 inline-flex items-center rounded-full border border-[#DCE6DF] bg-[#F5F8F6] px-4 py-1.5 text-xs font-medium text-[#0B1F16]">
            Developed by A. Harshavardhan, Anill, A.Rahul, G,Sriya
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {DEVELOPERS.map((dev) => (
            <div
              key={dev.name}
              className="group flex items-center gap-4 rounded-2xl border border-[#DCE6DF] bg-[#F5F8F6]/70 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E6B47]/40 hover:bg-white hover:shadow-sm"
            >
              <div
                aria-hidden
                className={`flex size-12 shrink-0 items-center justify-center rounded-xl text-sm font-semibold tracking-tight transition-transform duration-200 group-hover:scale-105 ${dev.accent}`}
              >
                {dev.initials}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-[15px] font-semibold tracking-tight text-[#0B1F16]">
                  {dev.name}
                </h3>
                <p className="mt-0.5 text-xs text-[#64786E]">UATPilot Development Team</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
