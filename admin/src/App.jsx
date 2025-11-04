
//App.jsx/admin fonctionne tres bien mais ajout de l'historique
/*import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./App.css";

import * as turf from "@turf/turf";

import { db, auth } from "./firebase";
import { ref, onValue, off } from "firebase/database";
import { onAuthStateChanged, signOut } from "firebase/auth";
import Auth from "./Auth";

export default function App() {
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [locationsMap, setLocationsMap] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [following, setFollowing] = useState(true);

  // communes + geofencing
  const [communesData, setCommunesData] = useState(null);
  const [currentCommune, setCurrentCommune] = useState(null);
  const [notifications, setNotifications] = useState([]);

  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const currentLocRef = useRef(null);
  const animationRef = useRef(null);

  const pathRef = useRef([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  // Initialiser la carte
  useEffect(() => {
    if (!user) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: [
              "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
            ],
            tileSize: 256,
            attribution:
              '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      center: [15.2663, -4.4419], // Kinshasa
      zoom: 12,
    });

    mapRef.current = map;

    // Charger GeoJSON des communes
    map.on("load", async () => {
      try {
        const response = await fetch("/communes.geojson"); // placé dans public/
        const communes = await response.json();
        setCommunesData(communes);

        map.addSource("communes", { type: "geojson", data: communes });

        // Remplissage très discret
        map.addLayer({
          id: "communes-fill",
          type: "fill",
          source: "communes",
          paint: {
            "fill-color": "#4CAF50",
            "fill-opacity": 0.05, // encore plus léger
          },
        });

        // Contours plus doux
        map.addLayer({
          id: "communes-outline",
          type: "line",
          source: "communes",
          paint: {
            "line-color": "#aaa", // gris clair
            "line-width": 1, // finesse
          },
        });

        console.log("Communes chargées !");
      } catch (err) {
        console.error("Erreur chargement communes.geojson", err);
      }
    });

    return () => map.remove();
  }, [user]);

  // Charger les utilisateurs
  useEffect(() => {
    if (!user) return;
    const usersRef = ref(db, "users");
    const cb = (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val).map(([id, u]) => ({
        id,
        name: u.name || id,
      }));
      setUsers(list);
    };
    onValue(usersRef, cb);
    return () => off(usersRef);
  }, [user]);

  // Charger les positions globales
  useEffect(() => {
    if (!user) return;
    const locRef = ref(db, "locations");
    const cb = (snap) => {
      const val = snap.val() || {};
      setLocationsMap(val);
    };
    onValue(locRef, cb);
    return () => off(locRef);
  }, [user]);

  // Animation du marqueur
  const animateMarkerTo = (startLngLat, endLngLat, duration = 1000) => {
    const marker = markerRef.current;
    if (!marker) return;
    const startTime = performance.now();

    const animate = (time) => {
      const t = Math.min((time - startTime) / duration, 1);
      const lng = startLngLat[0] + (endLngLat[0] - startLngLat[0]) * t;
      const lat = startLngLat[1] + (endLngLat[1] - startLngLat[1]) * t;
      marker.setLngLat([lng, lat]);
      if (t < 1) animationRef.current = requestAnimationFrame(animate);
    };

    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = requestAnimationFrame(animate);
  };

  // Helper: trouver la commune
  const findCommune = (lngLat) => {
    if (!communesData) return null;
    const pt = turf.point(lngLat);
    for (const feat of communesData.features) {
      if (turf.booleanPointInPolygon(pt, feat)) {
        return feat.properties?.name || feat.properties?.NAME || "Commune inconnue";
      }
    }
    return null;
  };

  // Suivi utilisateur + tracé + geofencing
  useEffect(() => {
    if (!user) return;

    if (currentLocRef.current) {
      off(currentLocRef.current);
      currentLocRef.current = null;
    }
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    pathRef.current = [];
    if (mapRef.current?.getSource("path")) {
      mapRef.current.removeLayer("path-line");
      mapRef.current.removeSource("path");
    }

    setCurrentCommune(null);

    if (!selectedId) return;

    const locRef = ref(db, `locations/${selectedId}`);
    currentLocRef.current = locRef;

    const cb = (snap) => {
      const pos = snap.val();
      if (!pos) return;

      const newLngLat = [pos.lng, pos.lat];

      // Marker
      if (!markerRef.current) {
        // Marqueur personnalisé style Google Maps
        const el = document.createElement('div');
        el.style.background = 'none';
        el.style.width = '40px';
        el.style.height = '40px';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'center';
        el.innerHTML = `<img src="https://maps.gstatic.com/mapfiles/api-3/images/spotlight-poi2_hdpi.png" style="width:32px;height:32px;" alt="marker" />`;
        markerRef.current = new maplibregl.Marker(el)
          .setLngLat(newLngLat)
          .addTo(mapRef.current);
      } else {
        const currentLngLat = markerRef.current.getLngLat();
        animateMarkerTo([currentLngLat.lng, currentLngLat.lat], newLngLat);
      }

      // Path
      pathRef.current.push(newLngLat);
      if (!mapRef.current.getSource("path")) {
        mapRef.current.addSource("path", {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: { type: "LineString", coordinates: pathRef.current },
          },
        });
        mapRef.current.addLayer({
          id: "path-line",
          type: "line",
          source: "path",
          paint: {
            "line-color": "#1976d2",
            "line-width": 3,
          },
        });
      } else {
        mapRef.current.getSource("path").setData({
          type: "Feature",
          geometry: { type: "LineString", coordinates: pathRef.current },
        });
      }

      if (following && mapRef.current) {
        mapRef.current.flyTo({ center: newLngLat, zoom: 15 });
      }

      // Détection commune
      const found = findCommune(newLngLat);
      if (found !== currentCommune) {
        if (found) {
          setNotifications((prev) => [
            { ts: Date.now(), text: `Utilisateur ${selectedId} est entré dans ${found}` },
            ...prev,
          ]);
        } else if (currentCommune) {
          setNotifications((prev) => [
            { ts: Date.now(), text: `Utilisateur ${selectedId} a quitté ${currentCommune}` },
            ...prev,
          ]);
        }
        setCurrentCommune(found);
      }
    };

    onValue(locRef, cb);

    return () => {
      off(locRef);
      if (markerRef.current) markerRef.current.remove();
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      if (mapRef.current?.getSource("path")) {
        mapRef.current.removeLayer("path-line");
        mapRef.current.removeSource("path");
      }
    };
  }, [user, selectedId, following, communesData]);

  const formatAgo = (ts) => {
    if (!ts) return "—";
    const d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return `${d}s`;
    if (d < 3600) return `${Math.floor(d / 60)}m`;
    return `${Math.floor(d / 3600)}h`;
  };

  const isOnline = (ts) => ts && Date.now() - ts < 2 * 60 * 1000;

  if (!user) {
    return <Auth onLogin={(u) => setUser(u)} />;
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div style={{ fontFamily: "'Reey', cursive", fontSize: 25, marginBottom: 15 }}>
          Technoweb
        </div>
        <h2><i className="fas fa-users"></i> Utilisateurs</h2>
        <p className="hint">Clique un nom pour suivre sa position en direct.</p>

        <div className="top-bar">
          <button
            onClick={() => {
              setSelectedId(null);
              if (markerRef.current) {
                markerRef.current.remove();
                markerRef.current = null;
              }
              if (mapRef.current?.getSource("path")) {
                mapRef.current.removeLayer("path-line");
                mapRef.current.removeSource("path");
              }
              setCurrentCommune(null);
            }}
            className="deselect-button"
          >
            Désélectionner
          </button>

          <label className="follow-toggle">
            <input
              type="checkbox"
              checked={following}
              onChange={(e) => setFollowing(e.target.checked)}
            />
            Follow
          </label>
        </div>

        <button onClick={() => signOut(auth)} className="logout-button">
          Déconnexion
        </button>

        <ul className="userList">
          {users.length === 0 && <li className="empty">Aucun utilisateur</li>}
          {users.map((u) => {
            const loc = locationsMap?.[u.id] || null;
            const ts = loc?.ts || null;
            return (
              <li
                key={u.id}
                className={`userItem ${selectedId === u.id ? "active" : ""}`}
                onClick={() => setSelectedId(u.id)}
              >
                <span
                  className="dot"
                  style={{ background: isOnline(ts) ? "#27ae60" : "#bbb" }}
                />
                <div>
                  <span className="name">{u.name}</span> <br />
                  <span className="small">{ts ? formatAgo(ts) : "pas de position"}</span>
                </div>
                {selectedId === u.id && currentCommune && (
                  <span className="communeTag">{currentCommune}</span>
                )}
              </li>
            );
          })}
        </ul>

        
        <div className="notifications">
          <h3>Notifications</h3>
          <button onClick={() => setNotifications([])} style={{marginBottom:8, padding:'2px 8px', fontSize:12}}>Tout effacer</button>
          {notifications.length === 0 && <div className="empty">Aucune notification</div>}
          {notifications.map((n, i) => (
            <div key={i} className="notifItem" style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
              <div>
                {n.text}
                <span style={{marginLeft:8, cursor:'pointer', color:'#e74c3c', fontWeight:'bold'}} onClick={() => setNotifications(notifications.filter((_, idx) => idx !== i))}>✖</span>
              </div>
              <div className="time">{new Date(n.ts).toLocaleString()}</div>
            </div>
          ))}
        </div>
      </aside>

      <div ref={mapContainer} className="map" />
    </div>
  );
}*/



////////////////////////////////////////////////////////////////////////==//////////////////////////////



//App.jsx/admin by grok with history, fonctionne parfaitement mais sanssites personinalisés
/*import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./App.css";
import * as turf from "@turf/turf";
import { db, auth } from "./firebase";
import { ref, onValue, off } from "firebase/database";
import { onAuthStateChanged, signOut } from "firebase/auth";
import Auth from "./Auth";

export default function App() {
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [locationsMap, setLocationsMap] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [following, setFollowing] = useState(true);
  const [communesData, setCommunesData] = useState(null);
  const [currentCommune, setCurrentCommune] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [mode, setMode] = useState("realtime");

  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const currentLocRef = useRef(null);
  const animationRef = useRef(null);
  const pathRef = useRef([]);

  // Vérification de l'utilisateur admin
  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        if (user) {
          console.log("UID connecté:", user.uid, "Email:", user.email);
          if (user.uid === "mX66XNJ1tgafDDQuPk4eOj9JyTf2") {
            setUser(user);
          } else {
            alert("Accès réservé à l’administrateur.");
            signOut(auth).catch((error) => console.error("Erreur lors de la déconnexion:", error));
            setUser(null);
          }
        } else {
          console.log("Aucun utilisateur connecté");
          setUser(null);
        }
      },
      (error) => {
        console.error("Erreur onAuthStateChanged:", error);
        setUser(null);
      }
    );
    return () => unsub();
  }, []);

  // Initialiser la carte
  useEffect(() => {
    if (!user) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: [
              "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
            ],
            tileSize: 256,
            attribution:
              '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      center: [15.2663, -4.4419],
      zoom: 12,
    });

    mapRef.current = map;

    map.on("load", async () => {
      try {
        const response = await fetch("/communes.geojson");
        const communes = await response.json();
        setCommunesData(communes);

        map.addSource("communes", { type: "geojson", data: communes });
        map.addLayer({
          id: "communes-fill",
          type: "fill",
          source: "communes",
          paint: {
            "fill-color": "#4CAF50",
            "fill-opacity": 0.05,
          },
        });
        map.addLayer({
          id: "communes-outline",
          type: "line",
          source: "communes",
          paint: {
            "line-color": "#aaa",
            "line-width": 1,
          },
        });

        console.log("Communes chargées !");
      } catch (err) {
        console.error("Erreur chargement communes.geojson", err);
      }
    });

    return () => map.remove();
  }, [user]);

  // Charger les utilisateurs
  useEffect(() => {
    if (!user) return;
    const usersRef = ref(db, "users");
    const cb = (snap) => {
      const val = snap.val() || {};
      console.log("Données users:", val);
      const list = Object.entries(val).map(([id, u]) => ({
        id,
        name: u.name || id,
      }));
      console.log("Liste utilisateurs:", list);
      setUsers(list);
    };
    onValue(usersRef, cb, (error) => {
      console.error("Erreur lecture users:", error);
    });
    return () => off(usersRef);
  }, [user]);

  // Charger les positions globales
  useEffect(() => {
    if (!user) return;
    const locRef = ref(db, "locations");
    const cb = (snap) => {
      const val = snap.val() || {};
      console.log("Données locations:", val);
      setLocationsMap(val);
    };
    onValue(locRef, cb, (error) => {
      console.error("Erreur lecture locations:", error);
    });
    return () => off(locRef);
  }, [user]);

  // Animation du marqueur
  const animateMarkerTo = (startLngLat, endLngLat, duration = 1000) => {
    const marker = markerRef.current;
    if (!marker) return;
    const startTime = performance.now();

    const animate = (time) => {
      const t = Math.min((time - startTime) / duration, 1);
      const lng = startLngLat[0] + (endLngLat[0] - startLngLat[0]) * t;
      const lat = startLngLat[1] + (endLngLat[1] - startLngLat[1]) * t;
      marker.setLngLat([lng, lat]);
      if (t < 1) animationRef.current = requestAnimationFrame(animate);
    };

    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = requestAnimationFrame(animate);
  };

  // Trouver la commune
  const findCommune = (lngLat) => {
    if (!communesData) return null;
    const pt = turf.point(lngLat);
    for (const feat of communesData.features) {
      if (turf.booleanPointInPolygon(pt, feat)) {
        return feat.properties?.name || feat.properties?.NAME || "Commune inconnue";
      }
    }
    return null;
  };

  // Mode temps réel
  useEffect(() => {
    if (!user || mode !== "realtime" || !selectedId) return;

    if (currentLocRef.current) {
      off(currentLocRef.current);
      currentLocRef.current = null;
    }
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    pathRef.current = [];
    if (mapRef.current?.getSource("path")) {
      mapRef.current.removeLayer("path-line");
      mapRef.current.removeSource("path");
    }

    setCurrentCommune(null);

    const locRef = ref(db, `locations/${selectedId}`);
    currentLocRef.current = locRef;

    const cb = (snap) => {
      const pos = snap.val();
      if (!pos) return;

      console.log("Position reçue:", pos);

      const newLngLat = [pos.lng, pos.lat];

      if (!markerRef.current) {
        const el = document.createElement("div");
        el.style.background = "none";
        el.style.width = "40px";
        el.style.height = "40px";
        el.style.display = "flex";
        el.style.alignItems = "center";
        el.style.justifyContent = "center";
        el.innerHTML = `<img src="/marker.png" style="width:32px;height:32px;" alt="marker" />`;
        markerRef.current = new maplibregl.Marker(el)
          .setLngLat(newLngLat)
          .addTo(mapRef.current);
      } else {
        const currentLngLat = markerRef.current.getLngLat();
        animateMarkerTo([currentLngLat.lng, currentLngLat.lat], newLngLat);
      }

      pathRef.current.push(newLngLat);
      if (!mapRef.current.getSource("path")) {
        mapRef.current.addSource("path", {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: { type: "LineString", coordinates: pathRef.current },
          },
        });
        mapRef.current.addLayer({
          id: "path-line",
          type: "line",
          source: "path",
          paint: {
            "line-color": "#1976d2",
            "line-width": 3,
          },
        });
      } else {
        mapRef.current.getSource("path").setData({
          type: "Feature",
          geometry: { type: "LineString", coordinates: pathRef.current },
        });
      }

      if (following && mapRef.current) {
        mapRef.current.flyTo({ center: newLngLat, zoom: 15 });
      }

      const found = findCommune(newLngLat);
      if (found !== currentCommune) {
        if (found) {
          setNotifications((prev) => [
            { ts: Date.now(), text: `Utilisateur ${selectedId} est entré dans ${found}` },
            ...prev,
          ]);
        } else if (currentCommune) {
          setNotifications((prev) => [
            { ts: Date.now(), text: `Utilisateur ${selectedId} a quitté ${currentCommune}` },
            ...prev,
          ]);
        }
        setCurrentCommune(found);
      }
    };

    onValue(locRef, cb, (error) => {
      console.error("Erreur lecture location:", error);
    });

    return () => {
      off(locRef);
      if (markerRef.current) markerRef.current.remove();
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      if (mapRef.current?.getSource("path")) {
        mapRef.current.removeLayer("path-line");
        mapRef.current.removeSource("path");
      }
    };
  }, [user, selectedId, following, communesData, mode]);

  // Mode historique
  useEffect(() => {
    if (!user || mode !== "history" || !selectedId || !selectedDate) return;

    if (currentLocRef.current) {
      off(currentLocRef.current);
      currentLocRef.current = null;
    }
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    pathRef.current = [];
    if (mapRef.current?.getSource("path")) {
      mapRef.current.removeLayer("path-line");
      mapRef.current.removeSource("path");
    }

    const trackRef = ref(db, `tracks/${selectedId}/${selectedDate}`);
    const cb = (snap) => {
      const data = snap.val() || {};
      console.log("Données tracks:", data);
      const coordinates = Object.entries(data)
        .map(([ts, pos]) => ({
          lng: pos.lng,
          lat: pos.lat,
          ts: parseInt(ts),
        }))
        .sort((a, b) => a.ts - b.ts)
        .map((pos) => [pos.lng, pos.lat]);

      pathRef.current = coordinates;

      if (coordinates.length > 0) {
        if (!mapRef.current.getSource("path")) {
          mapRef.current.addSource("path", {
            type: "geojson",
            data: {
              type: "Feature",
              geometry: { type: "LineString", coordinates },
            },
          });
          mapRef.current.addLayer({
            id: "path-line",
            type: "line",
            source: "path",
            paint: {
              "line-color": "#1976d2",
              "line-width": 3,
            },
          });
        } else {
          mapRef.current.getSource("path").setData({
            type: "Feature",
            geometry: { type: "LineString", coordinates },
          });
        }

        if (coordinates.length > 1) {
          const bounds = coordinates.reduce(
            (b, coord) => b.extend(coord),
            new maplibregl.LngLatBounds(coordinates[0], coordinates[0])
          );
          mapRef.current.fitBounds(bounds, { padding: 50 });
        } else if (coordinates.length === 1) {
          mapRef.current.flyTo({ center: coordinates[0], zoom: 15 });
        }

        const startEl = document.createElement("div");
        startEl.innerHTML = `<span style="background:green;color:white;padding:2px 6px;border-radius:12px;">Début</span>`;
        new maplibregl.Marker(startEl).setLngLat(coordinates[0]).addTo(mapRef.current);

        const endEl = document.createElement("div");
        endEl.innerHTML = `<span style="background:red;color:white;padding:2px 6px;border-radius:12px;">Fin</span>`;
        new maplibregl.Marker(endEl)
          .setLngLat(coordinates[coordinates.length - 1])
          .addTo(mapRef.current);
      }
    };

    onValue(trackRef, cb, (error) => {
      console.error("Erreur lecture tracks:", error);
    });

    return () => {
      off(trackRef);
      if (mapRef.current?.getSource("path")) {
        mapRef.current.removeLayer("path-line");
        mapRef.current.removeSource("path");
      }
    };
  }, [user, selectedId, selectedDate, mode]);

  const formatAgo = (ts) => {
    if (!ts) return "—";
    const d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return `${d}s`;
    if (d < 3600) return `${Math.floor(d / 60)}m`;
    return `${Math.floor(d / 3600)}h`;
  };

  const isOnline = (ts) => ts && Date.now() - ts < 2 * 60 * 1000;

  if (!user) {
    return <Auth onLogin={(user) => setUser(user)} />;
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div style={{ fontFamily: "'Reey', cursive", fontSize: 25, marginBottom: 15 }}>
          Technoweb
        </div>
        <h2>
          <i className="fas fa-users"></i> Utilisateurs
        </h2>
        <p className="hint">Clique un nom pour suivre sa position en direct.</p>

        <div className="top-bar">
          <button
            onClick={() => {
              console.log("Bouton Désélectionner cliqué");
              setSelectedId(null);
              setSelectedDate(null);
              setMode("realtime");
              if (markerRef.current) {
                markerRef.current.remove();
                markerRef.current = null;
              }
              if (mapRef.current?.getSource("path")) {
                mapRef.current.removeLayer("path-line");
                mapRef.current.removeSource("path");
              }
              setCurrentCommune(null);
            }}
            className="deselect-button"
          >
            Désélectionner
          </button>

          <label className="follow-toggle">
            <input
              type="checkbox"
              checked={following}
              onChange={(e) => {
                console.log("Follow toggle:", e.target.checked);
                setFollowing(e.target.checked);
              }}
              disabled={mode === "history"}
            />
            Follow
          </label>

          <div style={{ marginTop: 10 }}>
            <label>
              Mode :
              <select
                value={mode}
                onChange={(e) => {
                  console.log("Mode changé:", e.target.value);
                  setMode(e.target.value);
                }}
              >
                <option value="realtime">Temps réel</option>
                <option value="history">Historique</option>
              </select>
            </label>
          </div>

          {mode === "history" && (
            <div style={{ marginTop: 10 }}>
              <label>
                Date :
                <input
                  type="date"
                  value={selectedDate || ""}
                  onChange={(e) => {
                    console.log("Date sélectionnée:", e.target.value);
                    setSelectedDate(e.target.value);
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <button
          onClick={() => {
            console.log("Bouton Déconnexion cliqué");
            signOut(auth).catch((error) => console.error("Erreur déconnexion:", error));
          }}
          className="logout-button"
        >
          Déconnexion
        </button>

        <ul className="userList">
          {users.length === 0 && <li className="empty">Aucun utilisateur</li>}
          {users.map((u) => {
            const loc = locationsMap?.[u.id] || null;
            const ts = loc?.ts || null;
            return (
              <li
                key={u.id}
                className={`userItem ${selectedId === u.id ? "active" : ""}`}
                onClick={() => {
                  console.log("Utilisateur sélectionné:", u.id);
                  setSelectedId(u.id);
                }}
              >
                <span
                  className="dot"
                  style={{ background: isOnline(ts) ? "#27ae60" : "#bbb" }}
                />
                <div>
                  <span className="name">{u.name}</span> <br />
                  <span className="small">{ts ? formatAgo(ts) : "pas de position"}</span>
                </div>
                {selectedId === u.id && currentCommune && (
                  <span className="communeTag">{currentCommune}</span>
                )}
              </li>
            );
          })}
        </ul>

        <div className="notifications">
          <h3>Notifications</h3>
          <button
            onClick={() => {
              console.log("Bouton Effacer notifications cliqué");
              setNotifications([]);
            }}
            style={{ marginBottom: 8, padding: "2px 8px", fontSize: 12 }}
          >
            Tout effacer
          </button>
          {notifications.length === 0 && <div className="empty">Aucune notification</div>}
          {notifications.map((n, i) => (
            <div
              key={i}
              className="notifItem"
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
            >
              <div>
                {n.text}
                <span
                  style={{ marginLeft: 8, cursor: "pointer", color: "#e74c3c", fontWeight: "bold" }}
                  onClick={() => {
                    console.log("Notification supprimée:", i);
                    setNotifications(notifications.filter((_, idx) => idx !== i));
                  }}
                >
                  ✖
                </span>
              </div>
              <div className="time">{new Date(n.ts).toLocaleString()}</div>
            </div>
          ))}
        </div>
      </aside>

      <div ref={mapContainer} className="map" />
    </div>
  );
}*/

////////////////////////////////////////////////////////////////////////==//////////////////////////////

//nouveau App.jsx/admin avec sites personinalisés et historique
import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./App.css";
import * as turf from "@turf/turf";
import { db, auth } from "./firebase";
import { ref, onValue, off } from "firebase/database";
import { onAuthStateChanged, signOut } from "firebase/auth";
import Auth from "./Auth";

export default function App() {
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [locationsMap, setLocationsMap] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [following, setFollowing] = useState(true);
  const [communesData, setCommunesData] = useState(null);
  const [sitesData, setSitesData] = useState(null);
  const [currentCommune, setCurrentCommune] = useState(null);
  const [nearestSite, setNearestSite] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [mode, setMode] = useState("realtime");

  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const currentLocRef = useRef(null);
  const animationRef = useRef(null);
  const pathRef = useRef([]);
  const isMapLoaded = useRef(false);

  // Vérification de l'utilisateur admin
  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        if (user) {
          console.log("UID connecté:", user.uid, "Email:", user.email);
          if (user.uid === "mX66XNJ1tgafDDQuPk4eOj9JyTf2") {
            setUser(user);
          } else {
            alert("Accès réservé à l’administrateur.");
            signOut(auth).catch((error) => console.error("Erreur lors de la déconnexion:", error));
            setUser(null);
          }
        } else {
          console.log("Aucun utilisateur connecté");
          setUser(null);
        }
      },
      (error) => {
        console.error("Erreur onAuthStateChanged:", error);
        setUser(null);
      }
    );
    return () => unsub();
  }, []);

  // Initialiser la carte
  useEffect(() => {
    if (!user) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: [
              "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
              "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
            ],
            tileSize: 256,
            attribution:
              '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      center: [15.394095, -4.401246],
      zoom: 12,
    });

    mapRef.current = map;
    isMapLoaded.current = false;

    map.on("load", async () => {
      isMapLoaded.current = true;
      try {
        // Charger communes
        const communesResponse = await fetch("/communes.geojson");
        if (!communesResponse.ok) {
          throw new Error(`Erreur HTTP ${communesResponse.status}: Impossible de charger communes.geojson`);
        }
        const communes = await communesResponse.json();
        setCommunesData(communes);
        map.addSource("communes", { type: "geojson", data: communes });
        map.addLayer({
          id: "communes-fill",
          type: "fill",
          source: "communes",
          paint: {
            "fill-color": "#4CAF50",
            "fill-opacity": 0.05,
          },
        });
        map.addLayer({
          id: "communes-outline",
          type: "line",
          source: "communes",
          paint: {
            "line-color": "#aaa",
            "line-width": 1,
          },
        });
        console.log("Communes chargées !");

        // Charger sites
        const sitesResponse = await fetch("/sites.geojson");
        if (!sitesResponse.ok) {
          throw new Error(`Erreur HTTP ${sitesResponse.status}: Impossible de charger sites.geojson`);
        }
        const sites = await sitesResponse.json();
        setSitesData(sites);
        console.log("SitesData:", sites);
        map.addSource("sites", { type: "geojson", data: sites });

        // Charger icônes PNG pour sites
        if (isMapLoaded.current) {
          try {
            await new Promise((resolve, reject) => {
              console.log("Tentative de chargement de /icons/bureau.png");
              map.loadImage("/icons/bureau.png", (error, image) => {
                if (error) {
                  console.error("Échec du chargement de l'icône bureau:", error.message);
                  reject(error);
                  return;
                }
                if (isMapLoaded.current && mapRef.current) {
                  map.addImage("bureau-icon", image);
                  console.log("Icône bureau chargée avec succès");
                }
                resolve();
              });
            });
            await new Promise((resolve, reject) => {
              console.log("Tentative de chargement de /icons/depot.png");
              map.loadImage("/icons/depot.png", (error, image) => {
                if (error) {
                  console.error("Échec du chargement de l'icône depot:", error.message);
                  reject(error);
                  return;
                }
                if (isMapLoaded.current && mapRef.current) {
                  map.addImage("depot-icon", image);
                  console.log("Icône depot chargée avec succès");
                }
                resolve();
              });
            });
          } catch (err) {
            console.error("Erreur lors du chargement des icônes:", err.message);
          }
        }

        // Ajouter couche pour sites
        map.addLayer({
          id: "sites-layer",
          type: "symbol",
          source: "sites",
          layout: {
            "icon-image": ["match", ["get", "type"], "bureau", "bureau-icon", "depot", "depot-icon", "circle"],
            "icon-size": 1.5,
            "icon-allow-overlap": true,
          },
          paint: {
            "icon-color": "#FF0000",
          },
        });

        // Gérer les images manquantes
        map.on("styleimagemissing", (e) => {
          console.warn(`Image manquante détectée: ${e.id}. Utilisation du fallback (cercle rouge).`);
          if (!map.hasImage(e.id) && isMapLoaded.current && mapRef.current) {
            const canvas = document.createElement("canvas");
            canvas.width = 32;
            canvas.height = 32;
            const ctx = canvas.getContext("2d");
            ctx.beginPath();
            ctx.arc(16, 16, 14, 0, 2 * Math.PI);
            ctx.fillStyle = "#FF0000";
            ctx.fill();
            map.addImage(e.id, canvas);
            console.log(`Fallback appliqué pour l'image manquante: ${e.id}`);
          }
        });

        // Ajouter popups pour sites
        map.on("click", "sites-layer", (e) => {
          const coordinates = e.features[0].geometry.coordinates.slice();
          const properties = e.features[0].properties;
          new maplibregl.Popup()
            .setLngLat(coordinates)
            .setHTML(`
              <h3>${properties.name}</h3>
              <p>${properties.description}</p>
            `)
            .addTo(map);
        });
        map.on("mouseenter", "sites-layer", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "sites-layer", () => {
          map.getCanvas().style.cursor = "";
        });

        console.log("Sites personnalisés chargés !");
      } catch (err) {
        console.error("Erreur chargement geojson:", err.message);
      }
    });

    return () => {
      isMapLoaded.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [user]);

  // Charger les utilisateurs
  useEffect(() => {
    if (!user) return;
    const usersRef = ref(db, "users");
    const cb = (snap) => {
      const val = snap.val() || {};
      console.log("Données users:", val);
      const list = Object.entries(val).map(([id, u]) => ({
        id,
        name: u.name || id,
      }));
      console.log("Liste utilisateurs:", list);
      setUsers(list);
    };
    onValue(usersRef, cb, (error) => {
      console.error("Erreur lecture users:", error.message);
    });
    return () => off(usersRef);
  }, [user]);

  // Charger les positions globales
  useEffect(() => {
    if (!user) return;
    const locRef = ref(db, "locations");
    const cb = (snap) => {
      const val = snap.val() || {};
      console.log("Données locations:", val);
      setLocationsMap(val);
    };
    onValue(locRef, cb, (error) => {
      console.error("Erreur lecture locations:", error.message);
    });
    return () => off(locRef);
  }, [user]);

  // Animation du marqueur
  const animateMarkerTo = (startLngLat, endLngLat, duration = 1000) => {
    const marker = markerRef.current;
    if (!marker) return;
    const startTime = performance.now();

    const animate = (time) => {
      const t = Math.min((time - startTime) / duration, 1);
      const lng = startLngLat[0] + (endLngLat[0] - startLngLat[0]) * t;
      const lat = startLngLat[1] + (endLngLat[1] - startLngLat[1]) * t;
      marker.setLngLat([lng, lat]);
      if (t < 1) animationRef.current = requestAnimationFrame(animate);
    };

    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = requestAnimationFrame(animate);
  };

  // Trouver la commune
  const findCommune = (lngLat) => {
    if (!communesData) return null;
    const pt = turf.point(lngLat);
    for (const feat of communesData.features) {
      if (turf.booleanPointInPolygon(pt, feat)) {
        return feat.properties?.name || feat.properties?.NAME || "Commune inconnue";
      }
    }
    return null;
  };

  // Trouver le site le plus proche
  const findNearestSite = (lngLat) => {
    if (!sitesData || !sitesData.features.length) return null;
    const userPoint = turf.point(lngLat);
    let minDistance = Infinity;
    let nearest = null;

    sitesData.features.forEach((site) => {
      const sitePoint = turf.point(site.geometry.coordinates);
      const distance = turf.distance(userPoint, sitePoint, { units: "kilometers" });
      if (distance < minDistance) {
        minDistance = distance;
        nearest = { ...site.properties, distance: distance * 1000 };
      }
    });

    console.log("Nearest site:", nearest);
    return nearest;
  };

  // Mode temps réel
  useEffect(() => {
    if (!user || mode !== "realtime" || !selectedId) return;

    if (currentLocRef.current) {
      off(currentLocRef.current);
      currentLocRef.current = null;
    }
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    pathRef.current = [];
    if (mapRef.current?.getSource("path")) {
      mapRef.current.removeLayer("path-line");
      if (mapRef.current.getLayer("start-marker")) {
        mapRef.current.removeLayer("start-marker");
      }
      if (mapRef.current.getLayer("end-marker")) {
        mapRef.current.removeLayer("end-marker");
      }
      mapRef.current.removeSource("path");
    }

    setCurrentCommune(null);
    setNearestSite(null);

    const locRef = ref(db, `locations/${selectedId}`);
    currentLocRef.current = locRef;

    const cb = (snap) => {
      const pos = snap.val();
      if (!pos) return;

      console.log("Position reçue:", pos);

      const newLngLat = [pos.lng, pos.lat];

      if (!markerRef.current) {
        const el = document.createElement("div");
        el.style.background = "none";
        el.style.width = "40px";
        el.style.height = "40px";
        el.style.display = "flex";
        el.style.alignItems = "center";
        el.style.justifyContent = "center";
        el.innerHTML = `<i class="fas fa-user" style="font-size:24px;color:#1976d2;"></i>`;
        markerRef.current = new maplibregl.Marker(el)
          .setLngLat(newLngLat)
          .addTo(mapRef.current);
      } else {
        const currentLngLat = markerRef.current.getLngLat();
        animateMarkerTo([currentLngLat.lng, currentLngLat.lat], newLngLat);
      }

      pathRef.current.push(newLngLat);
      if (!mapRef.current.getSource("path")) {
        mapRef.current.addSource("path", {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: { type: "LineString", coordinates: pathRef.current },
          },
        });
        mapRef.current.addLayer({
          id: "path-line",
          type: "line",
          source: "path",
          paint: {
            "line-color": "#1976d2",
            "line-width": 3,
          },
        });
      } else {
        mapRef.current.getSource("path").setData({
          type: "Feature",
          geometry: { type: "LineString", coordinates: pathRef.current },
        });
      }

      if (following && mapRef.current) {
        mapRef.current.flyTo({ center: newLngLat, zoom: 15 });
      }

      const foundCommune = findCommune(newLngLat);
      if (foundCommune !== currentCommune) {
        if (foundCommune) {
          setNotifications((prev) => [
            { ts: Date.now(), text: `Utilisateur ${selectedId} est entré dans ${foundCommune}` },
            ...prev,
          ]);
        } else if (currentCommune) {
          setNotifications((prev) => [
            { ts: Date.now(), text: `Utilisateur ${selectedId} a quitté ${currentCommune}` },
            ...prev,
          ]);
        }
        setCurrentCommune(foundCommune);
      }

      const nearest = findNearestSite(newLngLat);
      if (nearest) {
        setNearestSite(nearest);
        if (nearest.distance < 500) {
          setNotifications((prev) => [
            { ts: Date.now(), text: `Utilisateur ${selectedId} est proche de ${nearest.name} (${nearest.distance.toFixed(0)} m)` },
            ...prev,
          ]);
        }
      }
    };

    onValue(locRef, cb, (error) => {
      console.error("Erreur lecture location:", error.message);
    });

    return () => {
      off(locRef);
      if (markerRef.current) markerRef.current.remove();
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      if (mapRef.current?.getSource("path")) {
        mapRef.current.removeLayer("path-line");
        if (mapRef.current.getLayer("start-marker")) {
          mapRef.current.removeLayer("start-marker");
        }
        if (mapRef.current.getLayer("end-marker")) {
          mapRef.current.removeLayer("end-marker");
        }
        mapRef.current.removeSource("path");
      }
    };
  }, [user, selectedId, following, communesData, sitesData, mode]);

  // Mode historique
  useEffect(() => {
    if (!user || mode !== "history" || !selectedId || !selectedDate) return;

    if (currentLocRef.current) {
      off(currentLocRef.current);
      currentLocRef.current = null;
    }
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    pathRef.current = [];
    if (mapRef.current?.getSource("path")) {
      mapRef.current.removeLayer("path-line");
      if (mapRef.current.getLayer("start-marker")) {
        mapRef.current.removeLayer("start-marker");
      }
      if (mapRef.current.getLayer("end-marker")) {
        mapRef.current.removeLayer("end-marker");
      }
      mapRef.current.removeSource("path");
    }

    setCurrentCommune(null);
    setNearestSite(null);

    const trackRef = ref(db, `tracks/${selectedId}/${selectedDate}`);
    const cb = (snap) => {
      const data = snap.val() || {};
      console.log("Données tracks:", data);
      const coordinates = Object.entries(data)
        .map(([ts, pos]) => ({
          lng: pos.lng,
          lat: pos.lat,
          ts: parseInt(ts),
        }))
        .sort((a, b) => a.ts - b.ts)
        .map((pos) => [pos.lng, pos.lat]);

      pathRef.current = coordinates;

      if (coordinates.length > 0 && mapRef.current && isMapLoaded.current) {
        if (!mapRef.current.getSource("path")) {
          mapRef.current.addSource("path", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: [
                {
                  type: "Feature",
                  geometry: { type: "LineString", coordinates },
                },
                {
                  type: "Feature",
                  geometry: { type: "Point", coordinates: coordinates[0] },
                  properties: { type: "start" },
                },
                {
                  type: "Feature",
                  geometry: { type: "Point", coordinates: coordinates[coordinates.length - 1] },
                  properties: { type: "end" },
                },
              ],
            },
          });
          mapRef.current.addLayer({
            id: "path-line",
            type: "line",
            source: "path",
            paint: {
              "line-color": "#1976d2",
              "line-width": 3,
            },
            filter: ["==", "$type", "LineString"],
          });
          // Charger icônes PNG pour historique
          try {
            console.log("Tentative de chargement de /icons/start.png");
            mapRef.current.loadImage("/icons/start.png", (error, image) => {
              if (error) {
                console.error("Échec du chargement de l'icône start:", error.message);
                return;
              }
              if (isMapLoaded.current && mapRef.current) {
                mapRef.current.addImage("start-icon", image);
                console.log("Icône start chargée avec succès");
              }
            });
            console.log("Tentative de chargement de /icons/end.png");
            mapRef.current.loadImage("/icons/end.png", (error, image) => {
              if (error) {
                console.error("Échec du chargement de l'icône end:", error.message);
                return;
              }
              if (isMapLoaded.current && mapRef.current) {
                mapRef.current.addImage("end-icon", image);
                console.log("Icône end chargée avec succès");
              }
            });
          } catch (err) {
            console.error("Erreur lors du chargement des icônes historiques:", err.message);
          }
          mapRef.current.addLayer({
            id: "start-marker",
            type: "symbol",
            source: "path",
            layout: {
              "icon-image": "start-icon",
              "icon-size": 1,
            },
            paint: {
              "icon-color": "#27ae60",
            },
            filter: ["==", ["get", "type"], "start"],
          });
          mapRef.current.addLayer({
            id: "end-marker",
            type: "symbol",
            source: "path",
            layout: {
              "icon-image": "end-icon",
              "icon-size": 1,
            },
            paint: {
              "icon-color": "#e74c3c",
            },
            filter: ["==", ["get", "type"], "end"],
          });
        } else {
          mapRef.current.getSource("path").setData({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: { type: "LineString", coordinates },
              },
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: coordinates[0] },
                properties: { type: "start" },
              },
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: coordinates[coordinates.length - 1] },
                properties: { type: "end" },
              },
            ],
          });
        }

        if (coordinates.length > 1) {
          const bounds = coordinates.reduce(
            (b, coord) => b.extend(coord),
            new maplibregl.LngLatBounds(coordinates[0], coordinates[0])
          );
          mapRef.current.fitBounds(bounds, { padding: 50 });
        } else if (coordinates.length === 1) {
          mapRef.current.flyTo({ center: coordinates[0], zoom: 15 });
        }
      }
    };

    onValue(trackRef, cb, (error) => {
      console.error("Erreur lecture tracks:", error.message);
    });

    return () => {
      off(trackRef);
      if (mapRef.current?.getSource("path")) {
        mapRef.current.removeLayer("path-line");
        if (mapRef.current.getLayer("start-marker")) {
          mapRef.current.removeLayer("start-marker");
        }
        if (mapRef.current.getLayer("end-marker")) {
          mapRef.current.removeLayer("end-marker");
        }
        mapRef.current.removeSource("path");
      }
    };
  }, [user, selectedId, selectedDate, mode]);

  const formatAgo = (ts) => {
    if (!ts) return "—";
    const d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return `${d}s`;
    if (d < 3600) return `${Math.floor(d / 60)}m`;
    return `${Math.floor(d / 3600)}h`;
  };

  const isOnline = (ts) => ts && Date.now() - ts < 2 * 60 * 1000;

  if (!user) {
    return <Auth onLogin={(user) => setUser(user)} />;
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        {/*<div style={{ fontFamily: "'Reey', cursive", fontSize: 25, marginBottom: 15 }}>
          Technoweb
        </div>*/}
        <h2>
          <i className="fas fa-location"></i> Live Tracking GPS
        </h2>
        <p className="hint">Clique un nom pour suivre sa position en direct.</p>

        <div className="top-bar">
          <button
            onClick={() => {
              console.log("Bouton Désélectionner cliqué");
              setSelectedId(null);
              setSelectedDate(null);
              setMode("realtime");
              setNearestSite(null);
              if (markerRef.current) {
                markerRef.current.remove();
                markerRef.current = null;
              }
              if (mapRef.current?.getSource("path")) {
                mapRef.current.removeLayer("path-line");
                if (mapRef.current.getLayer("start-marker")) {
                  mapRef.current.removeLayer("start-marker");
                }
                if (mapRef.current.getLayer("end-marker")) {
                  mapRef.current.removeLayer("end-marker");
                }
                mapRef.current.removeSource("path");
              }
              setCurrentCommune(null);
            }}
            className="deselect-button"
          >
            Désélectionner
          </button>

          <label className="follow-toggle">
            <input
              type="checkbox"
              checked={following}
              onChange={(e) => {
                console.log("Follow toggle:", e.target.checked);
                setFollowing(e.target.checked);
              }}
              disabled={mode === "history"}
            />
            Follow
          </label>

          <div className="mode-select" >
            <label>
              Mode :
              <select
                value={mode}
                onChange={(e) => {
                  console.log("Mode changé:", e.target.value);
                  setMode(e.target.value);
                }}
              >
                <option value="realtime">Temps réel</option>
                <option value="history">Historique</option>
              </select>
            </label>
          </div>

          {mode === "history" && (
            <div style={{ marginTop: 10 }}>
              <label>
                Date :
                <input
                  type="date"
                  value={selectedDate || ""}
                  onChange={(e) => {
                    console.log("Date sélectionnée:", e.target.value);
                    setSelectedDate(e.target.value);
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <button
          onClick={() => {
            console.log("Bouton Déconnexion cliqué");
            signOut(auth).catch((error) => console.error("Erreur déconnexion:", error.message));
          }}
          className="logout-button"
        >
          Déconnexion
        </button>

        <ul className="userList">
          {users.length === 0 && <li className="empty">Aucun utilisateur</li>}
          {users.map((u) => {
            const loc = locationsMap?.[u.id] || null;
            const ts = loc?.ts || null;
            return (
              <li
                key={u.id}
                className={`userItem ${selectedId === u.id ? "active" : ""}`}
                onClick={() => {
                  console.log("Utilisateur sélectionné:", u.id);
                  setSelectedId(u.id);
                }}
              >
                <span
                  className="dot"
                  style={{ background: isOnline(ts) ? "#27ae60" : "#bbb" }}
                />
                <div>
                  <span className="name"><i className="fas fa-user-circle"></i> {u.name}</span> <br />
                  <span className="small">{ts ? formatAgo(ts) : "pas de position"}</span>
                </div>
                {selectedId === u.id && currentCommune && (
                  <span className="communeTag">{currentCommune}</span>
                )}
              </li>
            );
          })}
        </ul>

        {selectedId && nearestSite && (
          <div className="nearest-site">
            <h4>Site le plus proche :</h4>
            <p>
              <strong>{nearestSite.name}</strong> ({nearestSite.distance.toFixed(0)} m)
            </p>
            <p>{nearestSite.description}</p>
          </div>
        )}

        <div className="notifications">
          <h3>Notifications</h3>
          <button
            onClick={() => {
              console.log("Bouton Effacer notifications cliqué");
              setNotifications([]);
            }}
            className="delete-all-button"
          >
            Tout effacer
          </button>
          {notifications.length === 0 && <div className="empty">Aucune notification</div>}
          {notifications.map((n, i) => (
            <div
              key={i}
              className="notifItem"
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
            >
              <div>
                {n.text}
                <span
                  style={{ marginLeft: 8, cursor: "pointer", color: "#e74c3c", fontWeight: "bold" }}
                  onClick={() => {
                    console.log("Notification supprimée:", i);
                    setNotifications(notifications.filter((_, idx) => idx !== i));
                  }}
                >
                  ✖
                </span>
              </div>
              <div className="time">{new Date(n.ts).toLocaleString()}</div>
            </div>
          ))}
        </div>
      </aside>

      <div ref={mapContainer} className="map" />
    </div>
  );
}