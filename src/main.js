import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY, SITE_TITLE } from "./config.js";

const $ = id => document.getElementById(id);
const isAdminPage = window.location.pathname.replace(/\/$/, "") === "/admin";
document.body.classList.toggle("admin-route", isAdminPage);

document.title = isAdminPage ? SITE_TITLE + " — Admin" : SITE_TITLE + " — Photography Portfolio";
if ($("brand-name")) $("brand-name").textContent = SITE_TITLE;
if ($("footer-name")) $("footer-name").textContent = SITE_TITLE;
if ($("year")) $("year").textContent = new Date().getFullYear();

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
let photos = [];
let currentIndex = 0;

function message(id, text, error = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.classList.toggle("error", error);
}

function publicUrl(path) {
  return supabase.storage.from("portfolio-photos").getPublicUrl(path).data.publicUrl;
}

function escapeHtml(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}


/* Submit a private letter for review */
if ($("letter-form")) {
  $("letter-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("letter-submit");
    const letter = $("letter-text").value.trim();
    const displayName = $("letter-name").value.trim();
    const email = $("letter-email").value.trim();
    const showName = $("letter-show-name").checked;

    if (!letter) {
      message("letter-message", "Please write a letter before submitting.", true);
      return;
    }
    if (showName && !displayName) {
      message("letter-message", "Please enter your name or leave the display-name box unchecked.", true);
      return;
    }

    button.disabled = true;
    button.textContent = "Sending…";
    message("letter-message", "Sending your letter…");
    const { error } = await supabase.from("future_letters").insert({
      letter,
      display_name: displayName || null,
      email: email || null,
      show_name: showName,
      status: "pending"
    });

    if (error) {
      message("letter-message", "Sorry, your letter could not be sent. Please try again.", true);
    } else {
      $("letter-form").reset();
      message("letter-message", "Thank you. Your letter has been received and is awaiting review.");
    }
    button.disabled = false;
    button.textContent = "Send your letter";
  });
}

/* Show only letters approved for public viewing */
async function loadApprovedLetters() {
  const list = $("public-letter-list");
  if (!list) return;
  const { data, error } = await supabase
    .from("future_letters")
    .select("id,letter,display_name,show_name,created_at")
    .eq("status", "approved")
    .order("created_at", { ascending: false });
  if (error) {
    list.innerHTML = '<p class="muted">Shared letters are temporarily unavailable.</p>';
    return;
  }
  if (!data || !data.length) {
    list.innerHTML = '<p class="muted">No letters have been shared yet. Be the first to leave a note for the future.</p>';
    return;
  }
  list.innerHTML = data.map(item =>
    '<article class="public-letter"><p class="public-letter-text">' +
    escapeHtml(item.letter).replace(/\\n/g, "<br>") +
    '</p>' +
    (item.show_name && item.display_name
      ? '<p class="public-letter-author">— ' + escapeHtml(item.display_name) + '</p>'
      : '') +
    '</article>'
  ).join("");
}

async function loadPhotos() {
  const { data, error } = await supabase
    .from("photos")
    .select("id,caption,storage_path,created_at")
    .order("created_at", { ascending: false });

  if (error) {
    $("gallery-grid").innerHTML = '<div class="setup-notice">Could not load gallery: ' + escapeHtml(error.message) + '</div>';
    return;
  }
  photos = data || [];
  renderGallery();
  renderPhotoOfTheDay();
}



function renderPhotoOfTheDay() {
  const section = $("photograph-of-the-day");
  if (!section) return;
  if (!photos.length) {
    $("daily-card").hidden = true;
    $("daily-empty").hidden = false;
    $("daily-date").textContent = "";
    return;
  }

  // Use UTC so every visitor sees the same photograph on the same calendar day.
  const today = new Date().toISOString().slice(0, 10);
  const dayNumber = Math.floor(Date.parse(today + "T00:00:00Z") / 86400000);
  const orderedPhotos = [...photos].sort((a, b) =>
    new Date(a.created_at) - new Date(b.created_at)
  );
  const featuredPhoto = orderedPhotos[dayNumber % orderedPhotos.length];
  const featuredIndex = photos.findIndex(p => p.id === featuredPhoto.id);

  $("daily-image").src = publicUrl(featuredPhoto.storage_path);
  $("daily-image").alt = featuredPhoto.caption || "Photograph of the day";
  $("daily-caption").textContent = featuredPhoto.caption || "A moment worth remembering.";
  $("daily-date").textContent = new Date(today + "T00:00:00").toLocaleDateString("en", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
  $("daily-card").hidden = false;
  $("daily-empty").hidden = true;
  $("daily-view-link").onclick = () => openLightbox(featuredIndex);
  $("daily-download").onclick = () => downloadPostcard(featuredIndex);
}

function renderGallery() {
  $("photo-count").textContent = photos.length + " photograph" + (photos.length === 1 ? "" : "s");
  $("empty-state").hidden = photos.length !== 0;
  $("gallery-grid").innerHTML = photos.map((p, i) =>
    '<button class="photo-card" data-photo="' + i + '" aria-label="Open photograph"><img src="' +
    publicUrl(p.storage_path) + '" alt="' + escapeHtml(p.caption || "Portfolio photograph") +
    '" loading="lazy"><span class="photo-caption">' + escapeHtml(p.caption || "Untitled") +
    '</span></button>'
  ).join("");

  document.querySelectorAll("[data-photo]").forEach(el =>
    el.addEventListener("click", () => openLightbox(Number(el.dataset.photo)))
  );
  updateMobileGalleryFocus();
}


function updateMobileGalleryFocus() {
  const track = $("gallery-grid");
  if (!track || window.innerWidth > 700) return;
  const cards = [...track.querySelectorAll(".photo-card")];
  if (!cards.length) return;
  const center = track.getBoundingClientRect().left + track.clientWidth / 2;
  let nearest = null;
  let nearestDistance = Infinity;
  cards.forEach(card => {
    const rect = card.getBoundingClientRect();
    const distance = Math.abs(rect.left + rect.width / 2 - center);
    if (distance < nearestDistance) { nearestDistance = distance; nearest = card; }
  });
  cards.forEach(card => card.classList.toggle("is-focused", card === nearest));
}

function openLightbox(i) {
  if (!photos.length) return;
  currentIndex = i;
  const p = photos[i];
  $("lightbox-image").src = publicUrl(p.storage_path);
  $("lightbox-image").alt = p.caption || "Portfolio photograph";
  $("lightbox-caption").textContent = p.caption || "";
  $("lightbox-share").onclick = () => sharePhoto(currentIndex);
  $("lightbox-download").onclick = () => downloadPostcard(currentIndex);
  $("lightbox").classList.add("open");
  $("lightbox").setAttribute("aria-hidden", "false");
}


async function loadPhotoImage(photo) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = publicUrl(photo.storage_path);
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("The photograph could not be loaded."));
  });
  return image;
}

async function createPostcard(photo) {
  const image = await loadPhotoImage(photo);
  const canvas = document.createElement("canvas");
  const width = 1200;
  const imageHeight = Math.round(width * image.height / image.width);
  const footerHeight = 250;
  canvas.width = width;
  canvas.height = imageHeight + footerHeight;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#F5F2EA";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, width, imageHeight);
  ctx.fillStyle = "#365B4A";
  ctx.font = "600 27px Arial, sans-serif";
  ctx.letterSpacing = "4px";
  ctx.fillText("MOMENTS BY MUZAHIDA", 66, imageHeight + 67);
  ctx.fillStyle = "#294B43";
  ctx.font = "32px Georgia, serif";
  const caption = photo.caption || "A moment worth remembering.";
  const words = caption.split(/\\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > 1060 && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((text, i) => ctx.fillText(text, 66, imageHeight + 122 + i * 43));
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), "image/png"));
}

async function sharePhoto(index) {
  const photo = photos[index];
  if (!photo) return;
  try {
    const blob = await createPostcard(photo);
    const file = new File([blob], "moments-by-muzahida.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      await navigator.share({ title: "Moments by Muzahida", text: photo.caption || "A moment worth remembering.", files: [file] });
    } else if (navigator.share) {
      await navigator.share({ title: "Moments by Muzahida", text: photo.caption || "A moment worth remembering.", url: window.location.href });
    } else {
      await navigator.clipboard.writeText(window.location.href);
      alert("This browser cannot share images directly. The website link has been copied; you can also download the postcard.");
    }
  } catch (error) {
    if (error.name !== "AbortError") alert("Sharing isn't available here. Please try downloading the postcard instead.");
  }
}

async function downloadPostcard(index) {
  const photo = photos[index];
  if (!photo) return;
  try {
    const blob = await createPostcard(photo);
    if (!blob) throw new Error("Could not create the postcard image.");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "moments-by-muzahida-" + photo.id + ".png";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    alert("The postcard could not be created. Please try again.");
  }
}

function closeLightbox() {
  $("lightbox").classList.remove("open");
  $("lightbox").setAttribute("aria-hidden", "true");
}

/* Desktop gallery carousel controls */
const galleryTrack = $("gallery-grid");
galleryTrack.addEventListener("scroll", updateMobileGalleryFocus, { passive: true });
window.addEventListener("resize", updateMobileGalleryFocus);
$("gallery-prev").addEventListener("click", () => {
  galleryTrack.scrollBy({ left: -galleryTrack.clientWidth, behavior: "smooth" });
});
$("gallery-next").addEventListener("click", () => {
  galleryTrack.scrollBy({ left: galleryTrack.clientWidth, behavior: "smooth" });
});

function stepLightbox(d) {
  if (photos.length) openLightbox((currentIndex + d + photos.length) % photos.length);
}

/* Touch swipe navigation for the full-screen photo viewer */
let touchStartX = 0;
let touchStartY = 0;
$("lightbox").addEventListener("touchstart", e => {
  if (!e.touches || e.touches.length !== 1) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });
$("lightbox").addEventListener("touchend", e => {
  if (!e.changedTouches || e.changedTouches.length !== 1) return;
  const deltaX = e.changedTouches[0].clientX - touchStartX;
  const deltaY = e.changedTouches[0].clientY - touchStartY;
  if (Math.abs(deltaX) < 55 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
  stepLightbox(deltaX < 0 ? 1 : -1);
}, { passive: true });

$("lightbox-close").addEventListener("click", closeLightbox);
$("lightbox-prev").addEventListener("click", () => stepLightbox(-1));
$("lightbox-next").addEventListener("click", () => stepLightbox(1));
$("lightbox").addEventListener("click", e => {
  if (e.target === $("lightbox")) closeLightbox();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeLightbox();
});

async function refreshSession() {
  const { data: { session } } = await supabase.auth.getSession();
  $("login-view").hidden = !!session;
  $("dashboard-view").hidden = !session;
  if (session) {
    $("signed-in-as").textContent = session.user.email;
    await loadAdminPhotos();
    await loadAdminLetters();
  }
}


async function loadAdminLetters() {
  const list = $("admin-letter-list");
  if (!list) return;
  list.textContent = "Loading letters…";
  const { data, error } = await supabase
    .from("future_letters")
    .select("id,letter,display_name,email,show_name,status,created_at")
    .order("created_at", { ascending: false });
  if (error) {
    list.textContent = "Could not load letters: " + error.message;
    return;
  }
  if (!data || !data.length) {
    list.textContent = "No letters have been submitted yet.";
    return;
  }
  list.innerHTML = data.map(item => {
    const date = new Date(item.created_at).toLocaleString();
    const who = item.display_name ? escapeHtml(item.display_name) : "Anonymous";
    const emailLine = item.email ? '<p class="admin-letter-email">Private email: ' + escapeHtml(item.email) + '</p>' : "";
    const actions = item.status === "pending"
      ? '<button class="primary" data-letter-action="approved" data-letter-id="' + item.id + '">Approve</button><button class="quiet" data-letter-action="rejected" data-letter-id="' + item.id + '">Reject</button>'
      : '<button class="quiet" data-letter-action="pending" data-letter-id="' + item.id + '">Move to pending</button>';
    return '<article class="admin-letter"><div class="admin-letter-meta"><strong>' + who + '</strong><span>' + escapeHtml(date) + '</span><span class="letter-status status-' + item.status + '">' + item.status + '</span></div><p class="admin-letter-body">' + escapeHtml(item.letter).replace(/\n/g, "<br>") + '</p>' + emailLine + '<div class="admin-letter-actions">' + actions + '<button class="delete-photo" data-letter-delete="' + item.id + '">Delete</button></div></article>';
  }).join("");
  list.querySelectorAll("[data-letter-action]").forEach(button => {
    button.addEventListener("click", () => updateLetterStatus(button.dataset.letterId, button.dataset.letterAction));
  });
  list.querySelectorAll("[data-letter-delete]").forEach(button => {
    button.addEventListener("click", () => deleteLetter(button.dataset.letterDelete));
  });
}

async function updateLetterStatus(id, status) {
  const { error } = await supabase.from("future_letters").update({ status }).eq("id", id);
  if (error) {
    alert("Could not update this letter: " + error.message);
    return;
  }
  await loadAdminLetters();
}

async function deleteLetter(id) {
  if (!confirm("Permanently delete this letter?")) return;
  const { error } = await supabase.from("future_letters").delete().eq("id", id);
  if (error) {
    alert("Could not delete this letter: " + error.message);
    return;
  }
  await loadAdminLetters();
}

async function loadAdminPhotos() {
  const { data, error } = await supabase
    .from("photos")
    .select("id,caption,storage_path,created_at")
    .order("created_at", { ascending: false });

  if (error) {
    $("admin-photo-list").textContent = error.message;
    return;
  }

  $("admin-photo-list").innerHTML = (data || []).map(p => {
    const uploadedAt = p.created_at
      ? new Date(p.created_at).toLocaleString("en-BD", {
          day: "numeric", month: "short", year: "numeric",
          hour: "numeric", minute: "2-digit", hour12: true,
          timeZone: "Asia/Dhaka"
        })
      : "Time unavailable";
    return '<div class="admin-photo"><img src="' + publicUrl(p.storage_path) +
      '" alt=""><div class="admin-photo-info"><span>' + escapeHtml(p.caption || "Untitled") +
      '</span><small>Uploaded: ' + escapeHtml(uploadedAt) +
      '</small></div><button class="delete-photo" data-delete="' + p.id +
      '" data-path="' + encodeURIComponent(p.storage_path) + '">Delete</button></div>';
  }).join("");

  document.querySelectorAll("[data-delete]").forEach(button =>
    button.addEventListener("click", () =>
      deletePhoto(button.dataset.delete, decodeURIComponent(button.dataset.path))
    )
  );
}

async function deletePhoto(id, path) {
  if (!confirm("Delete this photograph permanently?")) return;

  const { error: storageError } = await supabase.storage.from("portfolio-photos").remove([path]);
  if (storageError) {
    alert(storageError.message);
    return;
  }

  const { error } = await supabase.from("photos").delete().eq("id", id);
  if (error) {
    alert(error.message);
    return;
  }

  await loadAdminPhotos();
}

if (isAdminPage) {
  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    message("login-message", "Signing in…");
    const { error } = await supabase.auth.signInWithPassword({
      email: $("email").value,
      password: $("password").value
    });
    if (error) {
      message("login-message", error.message, true);
      return;
    }
    message("login-message", "");
    await refreshSession();
  });
  
  $("sign-out").addEventListener("click", async () => {
    await supabase.auth.signOut();
    await refreshSession();
  });
  
  $("upload-form").addEventListener("submit", async e => {
    e.preventDefault();
    const files = [...$("photo-file").files];
    const caption = $("caption").value.trim();
    const button = $("upload-button");
    if (!files.length) return;
  
    button.disabled = true;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
        message("upload-message", "Please choose JPG, PNG or WebP images under 10 MB.", true);
        button.disabled = false;
        return;
      }
  
      message("upload-message", "Uploading " + (i + 1) + " of " + files.length + "…");
      const ext = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = crypto.randomUUID() + "." + ext;
      const { error: storageError } = await supabase.storage
        .from("portfolio-photos")
        .upload(path, file, { contentType: file.type, upsert: false });
  
      if (storageError) {
        message("upload-message", storageError.message, true);
        button.disabled = false;
        return;
      }
  
      const { error: dbError } = await supabase.from("photos").insert({ caption, storage_path: path });
      if (dbError) {
        await supabase.storage.from("portfolio-photos").remove([path]);
        message("upload-message", dbError.message, true);
        button.disabled = false;
        return;
      }
    }
  
    $("upload-form").reset();
    message("upload-message", files.length + " photo(s) published successfully.");
    await loadAdminPhotos();
    button.disabled = false;
  });
  
}

if (isAdminPage) {
  refreshSession();
  supabase.auth.onAuthStateChange(() => {
    setTimeout(() => refreshSession(), 0);
  });
} else {
  loadPhotos();
  loadApprovedLetters();
}
