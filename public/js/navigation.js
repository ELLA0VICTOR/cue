const nav = document.querySelector("[data-nav]");

if (nav) {
  const update = () => nav.classList.toggle("solid", scrollY > innerHeight * 0.6);
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
}
