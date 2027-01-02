const box = document.querySelector("[data-until]");
if (box) {
  const until = Date.parse(box.dataset.until);
  const cells = box.querySelectorAll("b");
  const tick = () => {
    const left = Math.floor((until - Date.now()) / 1000);
    box.hidden = left <= 0;
    if (box.hidden) return;
    [left / 86400, (left / 3600) % 24, (left / 60) % 60, left % 60].forEach(
      (value, index) => {
        cells[index].textContent = String(Math.floor(value)).padStart(2, "0");
      },
    );
    setTimeout(tick, 1000);
  };
  tick();
}
