/* VISA WORLD passport pages: mount the shared shell on pre-rendered pages. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    UI.mount("passports");
    VisaData.ready().catch(function (error) {
      console.error(error);
      var select = document.getElementById("globalPassport");
      if (select) select.innerHTML = "<option>Data unavailable</option>";
    });
  });
})();