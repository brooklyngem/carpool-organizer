(() => {
  /* =========================================================
   *  STATE & PERSISTENCE
   * ========================================================= */
  const LS_KEY = "carpoolOrganizer.v1";

  /**
   * State shape:
   * {
   *   directory: { [id]: { id, name, isDriver:bool, capacity:int } },
   *                     // historical record of every person ever entered
   *   trip: {
   *     personIds: string[],          // people currently in the trip
   *     cars: { id, driverId, capacity, passengerIds: string[] }[]
   *     unassigned: string[],         // currently-unassigned people in the trip
   *   }
   * }
   */
  const defaultState = () => ({
    directory: {},
    trip: { personIds: [], cars: [], unassigned: [] }
  });

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      // basic shape repair
      parsed.directory = parsed.directory || {};
      parsed.trip = parsed.trip || { personIds: [], cars: [], unassigned: [] };
      parsed.trip.personIds = parsed.trip.personIds || [];
      parsed.trip.cars = parsed.trip.cars || [];
      parsed.trip.unassigned = parsed.trip.unassigned || [];
      return parsed;
    } catch {
      return defaultState();
    }
  }
  function saveState() {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  }
  function uid() { return Math.random().toString(36).slice(2, 10); }

  /* =========================================================
   *  HELPERS
   * ========================================================= */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function getPerson(id) { return state.directory[id]; }

  function getInitials(name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    return (parts[0][0] + parts[parts.length-1][0]).toUpperCase();
  }

  // Stable color from name
  function avatarHueFor(name) {
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h % 360;
  }

  function avatarStyleFor(person) {
    const hue = avatarHueFor(person.name);
    if (person.isDriver) {
      return `background: oklch(0.55 0.12 ${hue}); color: white;`;
    }
    return `background: oklch(0.88 0.06 ${hue}); color: oklch(0.30 0.10 ${hue});`;
  }

  function renderAvatar(person, size = "") {
    const cls = `avatar ${size} ${person.isDriver ? "driver" : ""}`;
    return `<div class="${cls}" style="${avatarStyleFor(person)}">${getInitials(person.name)}</div>`;
  }

  function totalSeatCount() {
    let s = 0;
    for (const id of state.trip.personIds) {
      const p = getPerson(id);
      if (p && p.isDriver) s += (p.capacity || 0) + 1; // +1 for driver themself
    }
    return s;
  }

  function isInTrip(personId) { return state.trip.personIds.includes(personId); }

  /* =========================================================
   *  TAB / VIEW
   * ========================================================= */
  let currentTab = "people";
  function setTab(tab) {
    currentTab = tab;
    $("#tabPeople").setAttribute("aria-selected", tab === "people");
    $("#tabTrip").setAttribute("aria-selected", tab === "trip");
    $("#viewPeople").style.display = tab === "people" ? "" : "none";
    $("#viewTrip").style.display = tab === "trip" ? "" : "none";
    
    // Update FAB based on current tab
    if (tab === "people") {
      $("#fabLabel").textContent = "Make Car Group";
      $("#fab").setAttribute("aria-label", "Make Car Group");
      $("#fab").innerHTML = '<span class="material-symbols-rounded">directions_car</span><span id="fabLabel">Make Car Group</span>';
    } else {
      $("#fabLabel").textContent = "Add Person";
      $("#fab").setAttribute("aria-label", "Add Person");
      $("#fab").innerHTML = '<span class="material-symbols-rounded">person_add</span><span id="fabLabel">Add Person</span>';
    }
    
    render();
  }
  $("#tabPeople").addEventListener("click", () => setTab("people"));
  $("#tabTrip").addEventListener("click", () => setTab("trip"));

  // Top bar elevation on scroll
  window.addEventListener("scroll", () => {
    $("#topbar").classList.toggle("scrolled", window.scrollY > 4);
  }, { passive: true });

  /* =========================================================
   *  RENDER: PEOPLE
   * ========================================================= */
  function render() {
    renderPeople();
    renderTrip();
  }

  function renderPeople() {
    const tripPeople = state.trip.personIds.map(getPerson).filter(Boolean);
    const summary = $("#peopleSummary");
    const empty = $("#emptyPeople");
    const list = $("#peopleList");

    if (tripPeople.length === 0) {
      summary.style.display = "none";
      empty.style.display = "";
      list.innerHTML = "";
      $("#peopleListActions").style.display = "none";
    } else {
      summary.style.display = "";
      empty.style.display = "none";
      $("#peopleListActions").style.display = "";
      const drivers = tripPeople.filter(p => p.isDriver);
      $("#statTotal").textContent = tripPeople.length;
      $("#statDrivers").textContent = drivers.length;
      $("#statSeats").textContent = totalSeatCount();
      list.innerHTML = tripPeople.map(personListItem).join("");
      // attach click to edit
      $$("#peopleList .list-item").forEach(el => {
        el.addEventListener("click", (e) => {
          if (e.target.closest(".js-remove")) return;
          openPersonDialog(el.dataset.id);
        });
      });
      $$("#peopleList .js-remove").forEach(el => {
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          removeFromTrip(el.dataset.id);
        });
      });
    }

    // suggestions: people in directory not in trip
    const suggestions = Object.values(state.directory)
      .filter(p => !isInTrip(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    const sug = $("#suggestSection");
    if (suggestions.length === 0) {
      sug.style.display = "none";
    } else {
      sug.style.display = "";
      $("#suggestCount").textContent = `${suggestions.length}`;
      $("#suggestRow").innerHTML = suggestions.map(p => `
        <button class="chip suggest" data-id="${p.id}" title="Add ${escapeHtml(p.name)} (right-click/long-press to remove)">
          <span class="material-symbols-rounded">add</span>
          <span>${escapeHtml(p.name)}</span>
          ${p.isDriver ? '<span class="material-symbols-rounded icon-fill" style="color:var(--md-sys-color-tertiary); font-size:16px;" title="Driver">directions_car</span>' : ""}
        </button>
      `).join("");
      $$("#suggestRow .chip").forEach(el => {
        let pressTimer = null;
        let longPressTriggered = false;

        // Regular click to add
        el.addEventListener("click", (e) => {
          if (longPressTriggered) {
            longPressTriggered = false;
            return;
          }
          addExistingToTrip(el.dataset.id);
        });

        // Right-click for mouse devices
        el.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          const personId = el.dataset.id;
          const p = getPerson(personId);
          showAnchoredMenu(el, [
            {
              icon: "delete",
              danger: true,
              label: "Remove from Suggested",
              action: () => {
                delete state.directory[personId];
                saveState();
                renderPeople();
                showSnackbar(`${p?.name || "Person"} removed from suggested.`);
              }
            }
          ]);
        });

        // Long press for touch devices
        const startPress = (e) => {
          longPressTriggered = false;
          pressTimer = setTimeout(() => {
            longPressTriggered = true;
            pressTimer = null;
            const personId = el.dataset.id;
            const p = getPerson(personId);
            showAnchoredMenu(el, [
              {
                icon: "delete",
                danger: true,
                label: "Remove from Suggested",
                action: () => {
                  delete state.directory[personId];
                  saveState();
                  renderPeople();
                  showSnackbar(`${p?.name || "Person"} removed from suggested.`);
                }
              }
            ]);
          }, 500); // 500ms long press
        };

        const cancelPress = () => {
          if (pressTimer) {
            clearTimeout(pressTimer);
            pressTimer = null;
          }
        };

        el.addEventListener("touchstart", startPress, { passive: true });
        el.addEventListener("touchend", cancelPress);
        el.addEventListener("touchcancel", cancelPress);
      });
    }
  }

  function personListItem(p) {
    return `
      <div class="list-item" data-id="${p.id}">
        <div class="leading">${renderAvatar(p)}</div>
        <div class="body">
          <div class="primary">${escapeHtml(p.name)}</div>
          <div class="secondary meta-row">
            ${p.isDriver
              ? `<span class="meta-tag driver"><span class="material-symbols-rounded">directions_car</span> Driver · ${p.capacity} seat${p.capacity === 1 ? "" : "s"}</span>`
              : `<span class="meta-tag">Passenger</span>`}
          </div>
        </div>
        <div class="trailing">
          <button class="icon-btn" title="Edit"><span class="material-symbols-rounded">edit</span></button>
          <button class="icon-btn js-remove" data-id="${p.id}" title="Remove from this trip"><span class="material-symbols-rounded">close</span></button>
        </div>
      </div>
    `;
  }

  /* =========================================================
   *  RENDER: TRIP
   * ========================================================= */
  function renderTrip() {
    const trip = state.trip;
    const empty = $("#tripEmpty");
    const content = $("#tripContent");
    if (trip.personIds.length === 0) {
      empty.style.display = "";
      content.style.display = "none";
      return;
    }
    empty.style.display = "none";
    content.style.display = "";

    // Reconcile: ensure unassigned + assigned = personIds
    const assigned = new Set();
    trip.cars.forEach(c => c.passengerIds.forEach(pid => assigned.add(pid)));
    trip.cars.forEach(c => assigned.add(c.driverId));
    trip.unassigned = trip.personIds.filter(id => !assigned.has(id));

    // Summary
    const totalSeats = trip.cars.reduce((s, c) => s + c.capacity + 1, 0);
    const totalSeated = trip.cars.reduce((s, c) => s + c.passengerIds.length + 1, 0);
    const overflow = trip.personIds.length - totalSeats;
    const summary = $("#assignSummary");
    summary.innerHTML = `
      <span class="stat"><span class="material-symbols-rounded" style="font-size:18px">groups</span><span class="v">${trip.personIds.length}</span> people</span>
      <span class="stat"><span class="material-symbols-rounded" style="font-size:18px">directions_car</span><span class="v">${trip.cars.length}</span> ${trip.cars.length === 1 ? "driver/car" : "drivers/cars"}</span>
      <span class="stat"><span class="material-symbols-rounded" style="font-size:18px">event_seat</span><span class="v">${totalSeated}/${totalSeats}</span> seats</span>
      ${overflow > 0
        ? `<span class="stat warn" style="margin-left:auto"><span class="material-symbols-rounded" style="font-size:18px">warning</span><span class="v">${overflow}</span> need a ride</span>`
        : ""}
    `;

    // Unassigned strip
    const unzone = $("#unassignedZone");
    if (trip.unassigned.length === 0) {
      unzone.innerHTML = `<span class="empty-slot-msg" style="color:var(--md-sys-color-on-surface-variant); font-size:13px;">Everyone is assigned 🎉</span>`;
    } else {
      unzone.innerHTML = trip.unassigned.map(id => {
        const p = getPerson(id);
        return `
          <div class="person-pill" draggable="true" data-id="${p.id}">
            ${renderAvatar(p, "sm")}
            <span>${escapeHtml(p.name)}</span>
          </div>`;
      }).join("");
    }
    $("#unassignedHead").textContent = `Unassigned (${trip.unassigned.length})`;

    // Cars
    const grid = $("#carsGrid");
    grid.innerHTML = trip.cars.map(carCardHtml).join("") + `
      <button class="add-car-card" id="btnAddCar2">
        <span class="material-symbols-rounded">add</span>
        Add Another Car
      </button>
    `;

    $("#btnAddCar2")?.addEventListener("click", openAddCarDialog);

    // Wire DnD + click for passengers/cars
    wireTripInteractions();
  }

  function carCardHtml(car) {
    const driver = getPerson(car.driverId);
    if (!driver) return ""; // safeguard
    const passengers = car.passengerIds.map(getPerson).filter(Boolean);
    const seatsTaken = passengers.length;
    const isFull = seatsTaken >= car.capacity;
    return `
      <div class="car-card ${isFull ? "full" : ""}" data-car-id="${car.id}">
        <div class="car-header">
          ${renderAvatar(driver)}
          <div class="driver-info">
            <div class="driver-name">${escapeHtml(driver.name)}</div>
            <div class="driver-sub">Driver</div>
          </div>
          <div class="car-cap ${isFull ? "full" : ""}">
            <span class="material-symbols-rounded" style="font-size:14px">event_seat</span>
            ${seatsTaken}/${car.capacity}
          </div>
          <button class="icon-btn js-car-menu" data-car-id="${car.id}" title="Car options">
            <span class="material-symbols-rounded">more_vert</span>
          </button>
        </div>
        <div class="passenger-list">
          ${passengers.map(p => `
            <div class="passenger" draggable="true" data-id="${p.id}" data-car-id="${car.id}">
              ${renderAvatar(p, "sm")}
              <span class="passenger-name">${escapeHtml(p.name)}</span>
              <button class="icon-btn js-eject" data-id="${p.id}" data-car-id="${car.id}" title="Send back to unassigned">
                <span class="material-symbols-rounded">close</span>
              </button>
            </div>
          `).join("")}
          ${seatsTaken < car.capacity
            ? Array.from({length: car.capacity - seatsTaken}, () => `
                <div class="passenger empty-slot js-empty-slot" data-car-id="${car.id}">
                  <span class="material-symbols-rounded" style="font-size:18px">person_add</span>
                  <span>Empty seat</span>
                </div>`).join("")
            : ""}
        </div>
      </div>
    `;
  }

  /* =========================================================
   *  TRIP INTERACTIONS (DnD + tap-to-move bottom sheet)
   * ========================================================= */
  let dragId = null;
  let dragSourceCarId = null;

  function wireTripInteractions() {
    // Draggable people (in cars)
    $$(".passenger[draggable='true']").forEach(el => {
      el.addEventListener("dragstart", (e) => {
        dragId = el.dataset.id;
        dragSourceCarId = el.dataset.carId;
        el.classList.add("dragging");
        e.dataTransfer.setData("text/plain", dragId);
        e.dataTransfer.effectAllowed = "move";
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        dragId = null;
        dragSourceCarId = null;
        $$(".drop-target").forEach(n => n.classList.remove("drop-target", "drop-full"));
      });
      // Tap to open move sheet (mobile-friendly)
      el.addEventListener("click", (e) => {
        if (e.target.closest(".js-eject")) return;
        openMoveSheet(el.dataset.id);
      });
    });

    // Eject -> unassign
    $$(".js-eject").forEach(el => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        movePerson(el.dataset.id, null);
      });
    });

    // Pills in unassigned strip
    $$(".person-pill[draggable='true']").forEach(el => {
      el.addEventListener("dragstart", (e) => {
        dragId = el.dataset.id;
        dragSourceCarId = "__unassigned__";
        el.classList.add("dragging");
        e.dataTransfer.setData("text/plain", dragId);
        e.dataTransfer.effectAllowed = "move";
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        dragId = null;
        dragSourceCarId = null;
        $$(".drop-target").forEach(n => n.classList.remove("drop-target", "drop-full"));
      });
      el.addEventListener("click", () => openMoveSheet(el.dataset.id));
    });

    // Drop targets: any car-card or unassigned zone
    const targets = [...$$(".car-card[data-car-id]"), $("#unassignedZone")];
    targets.forEach(t => {
      t.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        t.classList.add("drop-target");
        // Mark full state on car cards (not on unassigned zone)
        if (t.classList.contains("car-card")) {
          const carId = t.dataset.carId;
          const car = state.trip.cars.find(c => c.id === carId);
          // Treat as full only if dragged person isn't already in this car
          const draggedAlreadyHere = car && (car.passengerIds.includes(dragId) || car.driverId === dragId);
          const isFullForDrop = car && !draggedAlreadyHere && (car.passengerIds.length >= car.capacity);
          t.classList.toggle("drop-full", !!isFullForDrop);
        }
      });
      t.addEventListener("dragleave", () => t.classList.remove("drop-target", "drop-full"));
      t.addEventListener("drop", (e) => {
        e.preventDefault();
        t.classList.remove("drop-target", "drop-full");
        if (!dragId) return;
        const targetCarId = t.dataset.carId === "__unassigned__" ? null : t.dataset.carId;
        movePerson(dragId, targetCarId);
      });
    });

    // Empty slot click
    $$(".js-empty-slot").forEach(el => {
      el.addEventListener("click", () => {
        // Pick someone from unassigned
        const unassigned = state.trip.unassigned;
        if (unassigned.length === 0) {
          showSnackbar("No one to move — everyone's already in a car.");
          return;
        }
        openMoveToSpecificCar(el.dataset.carId);
      });
    });

    // Car options menu
    $$(".js-car-menu").forEach(el => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        openCarMenu(e.currentTarget, el.dataset.carId);
      });
    });
  }

  function movePerson(personId, targetCarId /* null = unassigned */) {
    const trip = state.trip;
    // Person must be in trip
    if (!trip.personIds.includes(personId)) return;
    // Cannot move a driver out of their own car
    const ownDriverCar = trip.cars.find(c => c.driverId === personId);
    if (ownDriverCar) {
      showSnackbar("Drivers stay with their own car. Edit them in People to make them a passenger.");
      return;
    }
    // Remove from any car
    trip.cars.forEach(c => {
      c.passengerIds = c.passengerIds.filter(id => id !== personId);
    });
    // If targeted, place in target car
    if (targetCarId) {
      const car = trip.cars.find(c => c.id === targetCarId);
      if (!car) return;
      if (car.driverId === personId) return; // already the driver
      if (car.passengerIds.length >= car.capacity) {
        showSnackbar(`${getPerson(car.driverId).name}'s car is full.`);
        return;
      }
      car.passengerIds.push(personId);
    }
    saveState();
    renderTrip();
  }

  /* =========================================================
   *  AUTO-ASSIGN (random)
   * ========================================================= */
  function autoAssign() {
    const trip = state.trip;
    if (trip.cars.length === 0) {
      // Auto-create cars for every driver in trip
      const drivers = trip.personIds.map(getPerson).filter(p => p && p.isDriver);
      if (drivers.length === 0) {
        showSnackbar("No drivers — mark someone as a driver first.");
        return;
      }
      trip.cars = drivers.map(d => ({
        id: uid(),
        driverId: d.id,
        capacity: d.capacity || 0,
        passengerIds: []
      }));
    } else {
      // Clear existing passenger assignments
      trip.cars.forEach(c => c.passengerIds = []);
    }
    // Passengers = trip people who are not drivers of any car
    const driverIds = new Set(trip.cars.map(c => c.driverId));
    const candidates = trip.personIds.filter(id => !driverIds.has(id));
    // Shuffle
    const shuffled = candidates.slice().sort(() => Math.random() - .5);
    // Round-robin fill cars by remaining capacity (prefer least-full)
    for (const pid of shuffled) {
      // pick car with most remaining capacity
      const car = trip.cars
        .filter(c => c.passengerIds.length < c.capacity)
        .sort((a, b) => (b.capacity - b.passengerIds.length) - (a.capacity - a.passengerIds.length))[0];
      if (!car) break; // overflow
      car.passengerIds.push(pid);
    }
    saveState();
    renderTrip();
    const totalSeats = trip.cars.reduce((s, c) => s + c.capacity, 0);
    const overflow = candidates.length - totalSeats;
    if (overflow > 0) {
      showSnackbar(`Sorry, there aren't enough seats! ${overflow} ${overflow === 1 ? "person" : "people"} couldn't be assigned — try adding another car.`);
    } else {
      showSnackbar("Everyone's been assigned to a car!");
    }
  }

  /* =========================================================
   *  CARS: ADD / DELETE
   * ========================================================= */
  function openAddCarDialog() {
    // Show all drivers in trip not already a driver
    const used = new Set(state.trip.cars.map(c => c.driverId));
    const candidates = state.trip.personIds
      .map(getPerson).filter(Boolean)
      .filter(p => p.isDriver && !used.has(p.id));
    const list = $("#addCarPicker");
    if (candidates.length === 0) {
      list.innerHTML = `<div class="empty" style="padding:24px 0;">
        <span class="material-symbols-rounded">no_crash</span>
        <h3>No available drivers</h3>
        <p>Everyone with a car is already driving. Mark another person as a driver in the People tab.</p>
      </div>`;
    } else {
      list.innerHTML = candidates.map(p => `
        <div class="list-item" data-id="${p.id}">
          ${renderAvatar(p)}
          <div class="body">
            <div class="primary">${escapeHtml(p.name)}</div>
            <div class="secondary">Fits ${p.capacity} passenger${p.capacity === 1 ? "" : "s"}</div>
          </div>
        </div>
      `).join("");
      $$("#addCarPicker .list-item").forEach(el => {
        el.addEventListener("click", () => {
          const p = getPerson(el.dataset.id);
          state.trip.cars.push({
            id: uid(), driverId: p.id, capacity: p.capacity || 0, passengerIds: []
          });
          saveState();
          closeDialog("addCarDialog");
          renderTrip();
          showSnackbar(`Added ${p.name}'s car.`);
        });
      });
    }
    openDialog("addCarDialog");
  }
  $("#btnAddCar").addEventListener("click", openAddCarDialog);
  $("#btnCancelAddCar").addEventListener("click", () => closeDialog("addCarDialog"));

  function openCarMenu(anchor, carId) {
    const car = state.trip.cars.find(c => c.id === carId);
    const driver = getPerson(car.driverId);
    pendingCarId = carId;
    showAnchoredMenu(anchor, [
      {
        icon: "shuffle", label: "Shuffle this car",
        action: () => { shuffleSingleCar(carId); }
      },
      {
        icon: "person_remove", label: "Empty seats",
        action: () => {
          car.passengerIds.forEach(() => {});
          car.passengerIds = [];
          saveState(); renderTrip(); showSnackbar(`Emptied ${driver.name}'s car.`);
        }
      },
      {
        icon: "delete", danger: true, label: "Remove car",
        action: () => {
          state.trip.cars = state.trip.cars.filter(c => c.id !== carId);
          saveState(); renderTrip();
          showSnackbar(`Removed ${driver.name}'s car. Passengers moved to unassigned.`);
        }
      }
    ]);
  }
  let pendingCarId = null;

  function shuffleSingleCar(carId) {
    const car = state.trip.cars.find(c => c.id === carId);
    if (!car) return;
    // Take from unassigned + this car
    const trip = state.trip;
    const pool = [...car.passengerIds, ...trip.unassigned];
    const shuffled = pool.sort(() => Math.random() - .5);
    car.passengerIds = shuffled.slice(0, car.capacity);
    saveState(); renderTrip();
  }

  /* =========================================================
   *  ADD / EDIT PERSON DIALOG
   * ========================================================= */
  let editingPersonId = null;
  function openPersonDialog(personId) {
    editingPersonId = personId || null;
    const p = personId ? getPerson(personId) : null;
    $("#personDialogTitle").textContent = p ? "Edit Person" : "Add Person";
    $("#fName").value = p?.name || "";
    $("#fDriver").checked = !!(p?.isDriver);
    capacityValue = p?.capacity ?? 3;
    renderCapacity();
    $("#btnDeletePerson").style.display = (p && !isInTrip(p.id)) ? "" : "none";
    // For people in trip, "Save" updates; the X in list removes from trip; delete-from-history shown only for non-trip records
    openDialog("personDialog");
    setTimeout(() => $("#fName").focus(), 50);
  }

  let capacityValue = 3;
  function renderCapacity() {
    const isDriver = $("#fDriver").checked;
    $("#capacityRow").style.display = isDriver ? "" : "none";
    $("#capValue").textContent = capacityValue;
    $("#capMinus").disabled = capacityValue <= 1;
    $("#capPlus").disabled = capacityValue >= 8;
  }
  $("#fDriver").addEventListener("change", renderCapacity);
  $("#capMinus").addEventListener("click", () => { if (capacityValue > 1) { capacityValue--; renderCapacity(); } });
  $("#capPlus").addEventListener("click", () => { if (capacityValue < 8) { capacityValue++; renderCapacity(); } });

  $("#btnCancelPerson").addEventListener("click", () => closeDialog("personDialog"));

  // Inline Add Person functionality
  let inlineCapacityValue = 3;
  const renderInlineCapacity = () => $("#inlineCapValue").textContent = inlineCapacityValue;
  renderInlineCapacity();

  $("#inlineDriver").addEventListener("change", (e) => {
    $("#inlineCapacitySection").style.display = e.target.checked ? "flex" : "none";
    $("#inlineCapacityHelper").style.display = e.target.checked ? "block" : "none";
  });

  $("#inlineCapMinus").addEventListener("click", () => { if (inlineCapacityValue > 1) { inlineCapacityValue--; renderInlineCapacity(); } });
  $("#inlineCapPlus").addEventListener("click", () => { if (inlineCapacityValue < 8) { inlineCapacityValue++; renderInlineCapacity(); } });

  $("#inlineAddBtn").addEventListener("click", () => {
    const name = $("#inlineName").value.trim();
    if (!name) { $("#inlineName").focus(); return; }
    const isDriver = $("#inlineDriver").checked;
    const capacity = isDriver ? inlineCapacityValue : 0;

    // Find existing by case-insensitive name match
    const existing = Object.values(state.directory).find(x => x.name.toLowerCase() === name.toLowerCase());
    let person;
    if (existing) {
      existing.name = name;
      existing.isDriver = isDriver;
      existing.capacity = capacity;
      person = existing;
    } else {
      person = { id: uid(), name, isDriver, capacity };
      state.directory[person.id] = person;
    }
    // Add to current trip
    if (!state.trip.personIds.includes(person.id)) {
      state.trip.personIds.unshift(person.id);
    }
    saveState();
    render();
    showSnackbar(`Added ${name}.`);

    // Reset inline form
    $("#inlineName").value = "";
    $("#inlineDriver").checked = false;
    $("#inlineCapacityRow").style.display = "none";
    inlineCapacityValue = 3;
    renderInlineCapacity();
  });

  // Enter key in inline name field adds person
  $("#inlineName").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("#inlineAddBtn").click();
    }
  });

  $("#btnSavePerson").addEventListener("click", () => {
    const name = $("#fName").value.trim();
    if (!name) { $("#fName").focus(); return; }
    const isDriver = $("#fDriver").checked;
    const capacity = isDriver ? capacityValue : 0;

    if (editingPersonId) {
      const p = getPerson(editingPersonId);
      const wasDriver = p.isDriver;
      p.name = name;
      p.isDriver = isDriver;
      p.capacity = capacity;
      // If they were a driver of a car and now aren't, remove that car
      if (wasDriver && !isDriver) {
        const car = state.trip.cars.find(c => c.driverId === p.id);
        if (car) {
          state.trip.cars = state.trip.cars.filter(c => c.id !== car.id);
        }
      }
      // If a driver's capacity changed, trim/refresh the car
      const myCar = state.trip.cars.find(c => c.driverId === p.id);
      if (myCar) {
        myCar.capacity = capacity;
        if (myCar.passengerIds.length > capacity) {
          myCar.passengerIds = myCar.passengerIds.slice(0, capacity);
        }
      }
      saveState();
      closeDialog("personDialog");
      render();
      showSnackbar(`Saved ${name}.`);
    } else {
      // Find existing by case-insensitive name match
      const existing = Object.values(state.directory).find(x => x.name.toLowerCase() === name.toLowerCase());
      let person;
      if (existing) {
        existing.name = name;
        existing.isDriver = isDriver;
        existing.capacity = capacity;
        person = existing;
      } else {
        person = { id: uid(), name, isDriver, capacity };
        state.directory[person.id] = person;
      }
      // Add to trip if not yet
      if (!isInTrip(person.id)) {
        state.trip.personIds.unshift(person.id);
      }
      saveState();
      closeDialog("personDialog");
      render();
      showSnackbar(`Added ${name} to trip.`);
    }
  });

  $("#btnDeletePerson").addEventListener("click", () => {
    const p = getPerson(editingPersonId);
    if (!p) return;
    confirm(
      "Remove From History?",
      `${p.name} will no longer show up as a suggestion. They're not in this trip, so nothing else changes.`,
      "Remove",
      () => {
        delete state.directory[p.id];
        saveState();
        closeDialog("personDialog");
        render();
      }
    );
  });

  /* =========================================================
   *  ADD/REMOVE FROM TRIP
   * ========================================================= */
  function addExistingToTrip(personId) {
    if (!isInTrip(personId)) state.trip.personIds.unshift(personId);
    saveState();
    render();
    const p = getPerson(personId);
    showSnackbar(`Added ${p.name}.`);
  }

  function removeFromTrip(personId) {
    const p = getPerson(personId);
    state.trip.personIds = state.trip.personIds.filter(id => id !== personId);
    // remove their car if they had one
    state.trip.cars = state.trip.cars.filter(c => c.driverId !== personId);
    // remove from passenger lists
    state.trip.cars.forEach(c => { c.passengerIds = c.passengerIds.filter(id => id !== personId); });
    saveState();
    render();
    showSnackbarUndo(`Removed ${p.name} from trip.`, () => {
      state.trip.personIds.unshift(personId);
      saveState(); render();
    });
  }

  /* =========================================================
   *  MOVE BOTTOM SHEET
   * ========================================================= */
  let pendingMovePersonId = null;
  function openMoveSheet(personId) {
    pendingMovePersonId = personId;
    const p = getPerson(personId);
    const ownDriverCar = state.trip.cars.find(c => c.driverId === personId);
    if (ownDriverCar) {
      showSnackbar("Drivers stay with their own car.");
      return;
    }
    $("#moveSheetTitle").textContent = `Move ${p.name} to…`;
    const list = $("#moveSheetList");
    const currentCar = state.trip.cars.find(c => c.passengerIds.includes(personId));
    const items = [];
    items.push(`
      <div class="list-item" data-target="__unassigned__">
        <div class="leading">
          <div class="avatar" style="background:var(--md-sys-color-surface-container-high); color:var(--md-sys-color-on-surface-variant);">
            <span class="material-symbols-rounded">person</span>
          </div>
        </div>
        <div class="body">
          <div class="primary">Unassigned</div>
          <div class="secondary">Send back to the unassigned list</div>
        </div>
        ${!currentCar ? '<div class="trailing"><span class="material-symbols-rounded" style="color:var(--md-sys-color-primary)">check</span></div>' : ""}
      </div>`);
    state.trip.cars.forEach(c => {
      const driver = getPerson(c.driverId);
      const taken = c.passengerIds.length;
      const full = taken >= c.capacity;
      const isCurrent = c.id === currentCar?.id;
      items.push(`
        <div class="list-item" data-target="${c.id}" ${full && !isCurrent ? 'style="opacity:.5"' : ""}>
          <div class="leading">${renderAvatar(driver)}</div>
          <div class="body">
            <div class="primary">${escapeHtml(driver.name)}'s car</div>
            <div class="secondary">${taken}/${c.capacity} seats${full && !isCurrent ? " · full" : ""}</div>
          </div>
          ${isCurrent ? '<div class="trailing"><span class="material-symbols-rounded" style="color:var(--md-sys-color-primary)">check</span></div>' : ""}
        </div>`);
    });
    list.innerHTML = items.join("");
    $$("#moveSheetList .list-item").forEach(el => {
      el.addEventListener("click", () => {
        const t = el.dataset.target;
        movePerson(pendingMovePersonId, t === "__unassigned__" ? null : t);
        closeBottomSheet();
      });
    });
    openBottomSheet();
  }
  function openMoveToSpecificCar(carId) {
    // open bottom sheet listing unassigned candidates
    const car = state.trip.cars.find(c => c.id === carId);
    const driver = getPerson(car.driverId);
    $("#moveSheetTitle").textContent = `Add to ${driver.name}'s car`;
    const list = $("#moveSheetList");
    const candidates = state.trip.unassigned.map(getPerson).filter(Boolean);
    if (candidates.length === 0) {
      list.innerHTML = `<div class="empty"><h3>No one available</h3><p>Everyone is in a car already.</p></div>`;
    } else {
      list.innerHTML = candidates.map(p => `
        <div class="list-item" data-target="${p.id}">
          ${renderAvatar(p)}
          <div class="body">
            <div class="primary">${escapeHtml(p.name)}</div>
            <div class="secondary">${p.isDriver ? "Has a car of their own" : "Passenger"}</div>
          </div>
        </div>`).join("");
      $$("#moveSheetList .list-item").forEach(el => {
        el.addEventListener("click", () => {
          movePerson(el.dataset.target, carId);
          closeBottomSheet();
        });
      });
    }
    openBottomSheet();
  }

  function openBottomSheet() {
    $("#scrim").classList.add("open");
    $("#moveSheet").classList.add("open");
  }
  function closeBottomSheet() {
    $("#scrim").classList.remove("open");
    $("#moveSheet").classList.remove("open");
  }

  /* =========================================================
   *  GENERIC DIALOGS
   * ========================================================= */
  let openDialogId = null;
  function openDialog(id) {
    openDialogId = id;
    $("#scrim").classList.add("open");
    $(`#${id}`).classList.add("open");
  }
  function closeDialog(id) {
    $(`#${id}`).classList.remove("open");
    if (!$(".bottomsheet.open")) $("#scrim").classList.remove("open");
    openDialogId = null;
  }
  $("#scrim").addEventListener("click", () => {
    if (openDialogId) closeDialog(openDialogId);
    if ($(".bottomsheet.open")) closeBottomSheet();
    closeAnchoredMenu();
    closeOverflowMenu();
  });

  function confirm(title, body, okLabel, onOk) {
    $("#confirmTitle").textContent = title;
    $("#confirmBody").textContent = body;
    $("#confirmOk").textContent = okLabel || "Confirm";
    const handler = () => {
      closeDialog("confirmDialog");
      $("#confirmOk").removeEventListener("click", handler);
      onOk();
    };
    $("#confirmOk").addEventListener("click", handler);
    openDialog("confirmDialog");
  }
  $("#confirmCancel").addEventListener("click", () => closeDialog("confirmDialog"));

  /* =========================================================
   *  ANCHORED MENU
   * ========================================================= */
  let menuEl = null;
  function showAnchoredMenu(anchor, items) {
    closeAnchoredMenu();
    const m = document.createElement("div");
    m.className = "menu";
    m.innerHTML = items.map((it, i) => `
      <button class="menu-item ${it.danger ? "danger" : ""}" data-i="${i}">
        <span class="material-symbols-rounded">${it.icon}</span>
        <span>${it.label}</span>
      </button>
    `).join("");
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    const top = r.bottom + 4;
    const right = window.innerWidth - r.right;
    m.style.top = `${top}px`;
    m.style.right = `${right}px`;
    requestAnimationFrame(() => m.classList.add("open"));
    m.addEventListener("click", (e) => {
      const btn = e.target.closest(".menu-item");
      if (!btn) return;
      const i = +btn.dataset.i;
      closeAnchoredMenu();
      items[i].action?.();
    });
    menuEl = m;
    setTimeout(() => {
      document.addEventListener("click", outsideMenu, { once: true });
    }, 0);
  }
  function outsideMenu(e) {
    if (menuEl && !menuEl.contains(e.target)) closeAnchoredMenu();
  }
  function closeAnchoredMenu() {
    if (menuEl) { menuEl.remove(); menuEl = null; }
  }

  /* Overflow menu */
  $("#overflowBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    const m = $("#overflowMenu");
    const r = e.currentTarget.getBoundingClientRect();
    m.style.top = `${r.bottom + 4}px`;
    m.style.right = `${window.innerWidth - r.right}px`;
    m.classList.toggle("open");
    if (m.classList.contains("open")) {
      setTimeout(() => document.addEventListener("click", outsideOverflow, { once: true }), 0);
    }
  });
  function outsideOverflow(e) {
    if (!$("#overflowMenu").contains(e.target)) closeOverflowMenu();
  }
  function closeOverflowMenu() { $("#overflowMenu").classList.remove("open"); }
  $("#menuHelp").addEventListener("click", () => {
    closeOverflowMenu();
    openDialog("helpDialog");
  });
  $("#menuClearTrip").addEventListener("click", () => {
    closeOverflowMenu();
    confirm("Reset Current Trip?", "People will be cleared from this trip but kept in history. Cars and assignments will be removed.", "Reset", () => {
      state.trip = { personIds: [], cars: [], unassigned: [] };
      saveState(); render(); showSnackbar("Trip reset.");
    });
  });
  $("#menuClearAll").addEventListener("click", () => {
    closeOverflowMenu();
    confirm("Clear All Data?", "This deletes everyone in your history and the current trip from this device. Cannot be undone.", "Clear All", () => {
      state = defaultState();
      saveState(); render(); showSnackbar("All data cleared.");
    });
  });
  $("#helpBtn").addEventListener("click", () => openDialog("helpDialog"));
  $("#btnCloseHelp").addEventListener("click", () => closeDialog("helpDialog"));

  /* =========================================================
   *  SNACKBAR
   * ========================================================= */
  let snackTimer = null;
  function showSnackbar(msg) {
    showSnackbarUndo(msg, null);
  }
  function showSnackbarUndo(msg, undoFn) {
    $("#snackbarMsg").textContent = msg;
    const action = $("#snackbarAction");
    if (undoFn) {
      action.style.display = "";
      action.textContent = "Undo";
      action.onclick = () => {
        undoFn();
        closeSnackbar();
      };
    } else {
      action.style.display = "none";
      action.onclick = null;
    }
    $("#snackbar").classList.add("open");
    clearTimeout(snackTimer);
    snackTimer = setTimeout(closeSnackbar, undoFn ? 5000 : 2800);
  }
  function closeSnackbar() {
    $("#snackbar").classList.remove("open");
  }

  /* =========================================================
   *  TRIP TOOLBAR ACTIONS
   * ========================================================= */
  $("#btnAutoAssign").addEventListener("click", autoAssign);
  $("#btnClearAssign").addEventListener("click", () => {
    if (state.trip.cars.length === 0) {
      showSnackbar("Nothing to clear.");
      return;
    }
    confirm(
      "Clear All Cars?",
      "All cars and passenger assignments will be removed. People stay in the trip and you can start over.",
      "Clear",
      () => {
        state.trip.cars = [];
        saveState(); renderTrip();
        showSnackbar("Cleared all cars. Start over by adding cars or auto-assigning.");
      }
    );
  });

  /* =========================================================
   *  FAB
   * ========================================================= */
  $("#fab").addEventListener("click", () => {
  if (currentTab === "people") {
    setTab("trip");
  } else {
    openPersonDialog(null);
  }
});

  $("#btnClearPeople").addEventListener("click", () => {
    if (state.trip.personIds.length === 0) {
      showSnackbar("No one to clear.");
      return;
    }
    confirm(
      "Clear People and Start Over?",
      "Removes everyone from this trip. They'll stay in your history and can be added back any time.",
      "Clear",
      () => {
        state.trip.personIds = [];
        state.trip.cars = [];
        state.trip.unassigned = [];
        saveState(); render();
        showSnackbar("People cleared. They're still in your history.");
      }
    );
  });

  /* =========================================================
   *  ESCAPE / KEYBINDS
   * ========================================================= */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (openDialogId) closeDialog(openDialogId);
      else if ($(".bottomsheet.open")) closeBottomSheet();
      else if (menuEl) closeAnchoredMenu();
      else closeOverflowMenu();
    }
    // Enter inside name field saves
    if (e.key === "Enter" && document.activeElement?.id === "fName") {
      $("#btnSavePerson").click();
    }
  });

  /* =========================================================
   *  UTIL
   * ========================================================= */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }

  /* =========================================================
   *  FIRST PAINT
   * ========================================================= */
  // Seed with a tiny example only the first run, so the empty state isn't *too* empty.
  // Actually — better UX: leave it empty so the user owns their data. (Skip seeding.)
  setTab("people");
  render();
})();
