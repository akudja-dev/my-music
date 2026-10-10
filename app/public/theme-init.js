// Тема до загрузки интерфейса: окно не мигает светлым фоном.
;(function () {
  try {
    var choice = localStorage.getItem("mymusic-theme") || "system"
    var prefersDark = !window.matchMedia || window.matchMedia("(prefers-color-scheme: dark)").matches
    if (choice === "dark" || (choice === "system" && prefersDark)) {
      document.documentElement.classList.add("dark")
    }
  } catch {
    document.documentElement.classList.add("dark")
  }
})()
