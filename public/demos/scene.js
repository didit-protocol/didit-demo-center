// The source artwork uses its own responsive layout. Fit it into the available
// space after fonts load, the viewport changes, or an interaction resizes it.
(() => {
  const page = document.querySelector(".ln-page");
  function fit() {
    const scale = Math.min(
      (innerWidth - 20) / page.offsetWidth,
      (innerHeight - 32) / page.offsetHeight,
      1.45,
    );
    page.style.setProperty("--fit", Math.max(0, scale));
  }
  new ResizeObserver(fit).observe(page);
  window.addEventListener("resize", fit);
  fit();

  // The packed AML page ships the final result and stage styles, but no
  // controller for its replay button. Drive the six stages of that artwork.
  const result = document.querySelector("[data-ash]");
  if (result && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const replay = result.querySelector(".ash-re");
    function run() {
      replay.disabled = true;
      result.className = "ash run pre";
      void result.offsetHeight;
      result.classList.remove("pre");
      [300, 900, 1300, 2100, 2730, 3450].forEach((time, index) => {
        setTimeout(() => {
          result.classList.add("s" + (index + 1));
          if (index === 5) replay.disabled = false;
        }, time);
      });
    }
    replay.addEventListener("click", run);
    run();
  }
})();
