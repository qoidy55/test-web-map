// Utility functions for marker appearance
// Function to extract numeric capacity from string format like "3000 Ton/jam"
function extractCapacity(capacityStr) {
    if (!capacityStr) return 0;
    var match = capacityStr.match(/(\d+)/);
    return match ? parseInt(match[1]) : 0;
}

// Function to determine color based on capacity
function getCapacityColor(capacityStr) {
    var capacity = extractCapacity(capacityStr);
    return capacity <= 1000 ? '#2c7bb6' :  // Low - Blue
           capacity <= 3000 ? '#abd9e9' :  // Low-Medium - Light Blue
           capacity <= 5000 ? '#ffffbf' :  // Medium - Yellow
           capacity <= 7000 ? '#fdae61' :  // Medium-High - Orange
                              '#d7191c';   // High - Red
}

// Function to determine marker size based on capacity
function getMarkerSize(capacityStr) {
    var capacity = extractCapacity(capacityStr);
    return capacity <= 1000 ? 15 :
           capacity <= 3000 ? 18 :
           capacity <= 5000 ? 21 :
           capacity <= 7000 ? 24 :
                              27;
}

document.addEventListener("DOMContentLoaded", function () {
    // === 1. Inisialisasi Peta ===
    var map = L.map("map").setView([0.6918, 100.6694], 11); // Zoom ke koordinat yang ditentukan
    
    // Collection to track all legends
    map._legends = {};
    
    // Collection to track all layers and their original opacities
    map._layerOpacities = {};
    
    // Store references to features by properties for interaction
    map._featureReferences = {
        // Initialize with proper structure for the factory locations
        lokasiPabrik: {
            byId: {},
            byKapasitasRange: {
                '≤ 1000 Ton/jam': [],
                '1001-3000 Ton/jam': [],
                '3001-5000 Ton/jam': [],
                '5001-7000 Ton/jam': [],
                '> 7000 Ton/jam': []
            },
            byKabupaten: {}
        }
    };
    
    // Function to handle legends toggling with layers
    map.on('overlayadd', function(e) {
        if (map._legends[e.name]) {
            map._legends[e.name].addTo(map);
        }
        
        // Update the layer dropdown when a layer is added
        updateLayerSelect();
    });
    
    map.on('overlayremove', function(e) {
        if (map._legends[e.name]) {
            map.removeControl(map._legends[e.name]);
        }
        
        // Update the layer dropdown when a layer is removed
        updateLayerSelect();
    });

    // === 2. Tambahkan Basemap ===
    var baseLayers = {
        "OpenStreetMap": L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors"
        }),
        "Google Satelit": L.tileLayer("http://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", {
            maxZoom: 20,
            subdomains: ["mt0", "mt1", "mt2", "mt3"]
        }),
        "Google Street": L.tileLayer("http://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
            maxZoom: 20,
            subdomains: ["mt0", "mt1", "mt2", "mt3"]
        })
    };

    baseLayers["OpenStreetMap"].addTo(map);
    
    // Membuat overlay maps untuk menyimpan semua layer
    var overlayMaps = {};
    
    // Variable to store the ordered overlay maps (made global to the script)
    var orderedOverlayMaps = {};
    
    // === 3. Layer Grup untuk Menyimpan Marker ===
    let markerGroup = L.layerGroup().addTo(map);
    
    // === 4. Fungsi untuk load data GeoJSON ===
    function loadGeoJSONLayers() {
        // Load script data - tambahkan data baru
        var scriptTags = [
            "data/CentralPoint_10.js",  // Data Central Point
            "data/PTPNV_8.js"         // Data PTPN V
            
        ];
        
        // Load semua script GeoJSON
        scriptTags.forEach(function(src) {
            var script = document.createElement('script');
            script.src = src;
            script.onload = function() {
                console.log("Loaded: " + src);
            };
            document.head.appendChild(script);
        });
        
        // Tunggu sampai semua script dimuat
        setTimeout(function() {
            setupGeoJSONLayers();
            setupRasterLayers();  // Tambahan untuk layer raster
        }, 1000);
    }
    
    // Fungsi untuk menampilkan data raster dari folder data
    function setupRasterLayers() {
        // Data raster PNG yang ada di folder data
        var rasterLayers = [ ];
        
        // Dapatkan layer control yang sudah dibuat di setupGeoJSONLayers
        var layerControl = map._layerControl;
        
        // Jika tidak ada layer control, maka buat baru
        if (!layerControl) {
            console.warn("Layer control belum dibuat, membuat baru");
            layerControl = L.control.layers(baseLayers).addTo(map);
            map._layerControl = layerControl;
        }
        
        // Tambahkan semua raster layer ke map dan layer control
        rasterLayers.forEach(function(raster) {
            var imageOverlay = L.imageOverlay(raster.file, raster.bounds, {
                opacity: 0.7,
                interactive: true
            });
            
            // Register layer with opacity tracking
            if (!map._layerOpacities[raster.name]) {
                map._layerOpacities[raster.name] = {
                    opacity: 0.7 // Default opacity set in imageOverlay options
                };
            }
            
            // Tambahkan ke overlay maps object
            overlayMaps[raster.name] = imageOverlay;
            
            // Tambahkan overlay ke layer control dengan icon legend
            var rasterIndex = raster.name === "CH4" ? "3" : 
                            raster.name === "CO" ? "4" : 
                            raster.name === "NDVI" ? "7" : 
                            raster.name === "NO2" ? "5" : 
                            raster.name === "SO2" ? "6" : "";
                            
            var legendHtml = '<img src="legend/' + raster.name + '_' + rasterIndex + '.png" height="16" style="vertical-align: middle"> ' + raster.name;
            layerControl.addOverlay(imageOverlay, legendHtml);
            
            // Create raster legend
            var rasterLegend = L.control({ position: 'bottomleft' });
            rasterLegend.onAdd = function(map) {
                var div = L.DomUtil.create('div', 'info legend');
                div.innerHTML = '<b>' + raster.name + '</b><br/>' +
                                '<img src="legend/' + raster.name + '_' + rasterIndex + '.png" height="40">';
                return div;
            };
            map._legends[raster.name] = rasterLegend;
        });
    }
    
    // === 5. Setup GeoJSON Layers setelah dimuat ===
    function setupGeoJSONLayers() {
        // Inisialisasi container untuk overlay layers
        var bounds_group = new L.featureGroup([]);
        
        // PTPN V Layer (outline) + Choropleth by Usia
        if (typeof json_PTPNV_8 !== 'undefined') {
            // Helper: color scale for usia (years)
            function getUsiaColor(u) {
                if (u === null || typeof u === 'undefined' || isNaN(+u)) return '#cccccc';
                var usia = +u;
                return usia > 20 ? '#006837' :
                       usia > 15 ? '#31a354' :
                       usia > 10 ? '#78c679' :
                       usia > 5  ? '#c2e699' :
                                   '#ffffcc';
            }

            // Outline layer (keeps original appearance)
            var layer_PTPNV_outline = L.geoJson(json_PTPNV_8, {
                attribution: '',
                interactive: true,
                style: function(feature) {
                    return {
                        color: 'rgba(0,0,0,0.8)',
                        weight: 1.0,
                        fillOpacity: 0 // no fill for outline
                    };
                },
                onEachFeature: function(feature, layer) {
                    if (feature.properties) {
                        var kebun = feature.properties.kebun || '-';
                        var luas = feature.properties.Luas || '-';
                        var umur = feature.properties.Umur || '-';
                        var usia = feature.properties.Usia || '-';
                        var produksi = feature.properties.Produksi || '-';
                        
                        var popupContent = '<div style="font-family: Arial, sans-serif; min-width: 200px;">' +
                            '<h3 style="margin: 0 0 10px 0; color: #2c3e50; border-bottom: 1px solid #eee; padding-bottom: 5px;">Informasi Lahan</h3>' +
                            '<table style="width: 100%; border-collapse: collapse;">' +
                            '<tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold; color: #333;">Kebun:</td><td style="padding: 8px;">' + kebun + '</td></tr>' +
                            '<tr><td style="padding: 8px; font-weight: bold; color: #333;">Luas:</td><td style="padding: 8px;">' + luas + ' ha</td></tr>' +
                            '<tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold; color: #333;">Umur:</td><td style="padding: 8px;">' + umur + '</td></tr>' +
                            '<tr><td style="padding: 8px; font-weight: bold; color: #333;">Usia:</td><td style="padding: 8px;">' + usia + ' tahun</td></tr>' +
                            '<tr style="background-color: #f9f9f9;"><td style="padding: 8px; font-weight: bold; color: #333;">Produksi:</td><td style="padding: 8px;">' + produksi + '</td></tr>' +
                            '</table>' +
                            '</div>';
                        
                        layer.bindPopup(popupContent, {
                            maxWidth: 300,
                            className: 'custom-popup'
                        });
                    }
                }
            });
            bounds_group.addLayer(layer_PTPNV_outline);
            map.addLayer(layer_PTPNV_outline);
            
            var outlineName = "PTPN V (outline)";
            overlayMaps[outlineName] = layer_PTPNV_outline;
            
            // Create legend for PTPN outline
            var ptpnOutlineLegend = L.control({ position: 'bottomleft' });
            ptpnOutlineLegend.onAdd = function(map) {
                var div = L.DomUtil.create('div', 'info legend');
                div.innerHTML = '<b>PTPN V (outline)</b><br/>' +
                            '<div style="margin:4px 0;border:1px solid rgba(0,0,0,0.8);height:4px;width:20px;display:inline-block;"></div> PTPN V (outline)';
                return div;
            };
            map._legends[outlineName] = ptpnOutlineLegend;
            
            // Add legend if layer is already visible
            if (map.hasLayer(layer_PTPNV_outline)) {
                ptpnOutlineLegend.addTo(map);
            }

            // Choropleth layer styled by properties.Usia
            var layer_PTPNV_usia = L.geoJson(json_PTPNV_8, {
                attribution: '',
                interactive: true,
                style: function(feature) {
                    var usia = feature && feature.properties ? feature.properties.Usia : null;
                    return {
                        color: '#444444',
                        weight: 0.6,
                        opacity: 1,
                        fillColor: getUsiaColor(usia),
                        fillOpacity: 0.8
                    };
                },
                onEachFeature: function(feature, layer) {
                    var usia = feature && feature.properties ? feature.properties.Usia : 'N/A';
                    var kebun = feature && feature.properties ? feature.properties.kebun || '' : '';
                    var popupContent = '<table>' +
                        '<tr><td><b>Kebun:</b></td><td>' + kebun + '</td></tr>' +
                        '<tr><td><b>Usia (tahun):</b></td><td>' + usia + '</td></tr>';
                    if (feature.properties) {
                        // include a couple other useful attrs if present
                        if (feature.properties.Produksi !== undefined) popupContent += '<tr><td><b>Produksi:</b></td><td>' + feature.properties.Produksi + '</td></tr>';
                        if (feature.properties.Luas !== undefined) popupContent += '<tr><td><b>Luas (ha):</b></td><td>' + feature.properties.Luas + '</td></tr>';
                    }
                    popupContent += '</table>';
                    layer.bindPopup(popupContent);
                }
            });
            bounds_group.addLayer(layer_PTPNV_usia);
            // Do not auto-add choropleth to map by default; keep it in layer control so user toggles it
            overlayMaps["Usia"] = layer_PTPNV_usia;

            // Add legend for usia classes
            var usiaLegend = L.control({ position: 'bottomleft' });
            usiaLegend.onAdd = function(map) {
                var div = L.DomUtil.create('div', 'info legend');
                var grades = [0, 6, 11, 16, 21];
                div.innerHTML = '<b>Usia (tahun)</b><br/>';
                for (var i = 0; i < grades.length - 1; i++) {
                    var from = grades[i];
                    var to = grades[i+1]-1;
                    var color = getUsiaColor(from+1);
                    div.innerHTML +=
                        '<i style="background:' + color + ';width:18px;height:12px;display:inline-block;margin-right:6px;"></i> ' +
                        from + (to ? '&ndash;' + to : '+') + '<br/>';
                }
                div.innerHTML += '<i style="background:' + getUsiaColor(null) + ';width:18px;height:12px;display:inline-block;margin-right:6px;"></i> N/A';
                return div;
            };
            
            // Register legend with map but don't add it yet
            map._legends["Usia"] = usiaLegend;
        }

        // --- Choropleth for Produksi (computed breaks) ---
        if (typeof json_PTPNV_8 !== 'undefined') {
            // collect produksi values
            var produksiVals = [];
            json_PTPNV_8.features.forEach(function(f) {
                if (f && f.properties && f.properties.Produksi != null) {
                    var v = parseFloat(f.properties.Produksi);
                    if (!isNaN(v)) produksiVals.push(v);
                }
            });

            if (produksiVals.length > 0) {
                produksiVals.sort(function(a,b){return a-b;});
                var pMin = produksiVals[0];
                var pMax = produksiVals[produksiVals.length-1];
                var range = pMax - pMin;
                // create 5-class breaks
                var breaks = [pMin, pMin + range*0.25, pMin + range*0.5, pMin + range*0.75, pMax];

                function getProduksiColor(v) {
                    if (v === null || typeof v === 'undefined' || isNaN(+v)) return '#eeeeee';
                    v = +v;
                    return v > breaks[3] ? '#800026' :
                           v > breaks[2] ? '#bd0026' :
                           v > breaks[1] ? '#e31a1c' :
                           v > breaks[0] ? '#fc4e2a' :
                                           '#ffeda0';
                }

                var layer_PTPNV_produksi = L.geoJson(json_PTPNV_8, {
                    attribution: '',
                    interactive: true,
                    style: function(feature) {
                        var p = feature && feature.properties ? feature.properties.Produksi : null;
                        return {
                            color: '#333333',
                            weight: 0.5,
                            fillColor: getProduksiColor(p),
                            fillOpacity: 0.85
                        };
                    },
                    onEachFeature: function(feature, layer) {
                        var kebun = feature && feature.properties ? feature.properties.kebun || '' : '';
                        var produksi = feature && feature.properties ? feature.properties.Produksi : 'N/A';
                        var popup = '<table>' +
                            '<tr><td><b>Kebun:</b></td><td>' + kebun + '</td></tr>' +
                            '<tr><td><b>Produksi:</b></td><td>' + produksi + '</td></tr>';
                        if (feature.properties && feature.properties.Usia !== undefined) popup += '<tr><td><b>Usia:</b></td><td>' + feature.properties.Usia + '</td></tr>';
                        popup += '</table>';
                        layer.bindPopup(popup);
                    }
                });

                bounds_group.addLayer(layer_PTPNV_produksi);
                overlayMaps["Produksi"] = layer_PTPNV_produksi;

                // Produksi legend
                var produksiLegend = L.control({ position: 'bottomleft' });
                produksiLegend.onAdd = function(map) {
                    var div = L.DomUtil.create('div', 'info legend');
                    div.innerHTML = '<b>Produksi</b><br/>';
                    var displayBreaks = [breaks[0], breaks[1], breaks[2], breaks[3], breaks[4]];
                    for (var i=0;i<displayBreaks.length-1;i++){
                        var from = Math.round(displayBreaks[i]*100)/100;
                        var to = Math.round((displayBreaks[i+1])*100)/100;
                        var color = getProduksiColor((displayBreaks[i]+displayBreaks[i+1])/2);
                        div.innerHTML += '<i style="background:'+color+';width:18px;height:12px;display:inline-block;margin-right:6px;"></i> '+from+' &ndash; '+to+'<br/>';
                    }
                    return div;
                };
                map._legends["Produksi"] = produksiLegend;
            }
        }
        
        // Pabrik Sawit Layer
        if (typeof json_PabrikSawit_9 !== 'undefined') {
            var layer_PabrikSawit = L.geoJson(json_PabrikSawit_9, {
                attribution: '',
                interactive: true,
                pointToLayer: function(feature, latlng) {
                    return L.marker(latlng, {
                        icon: L.icon({
                            iconUrl: 'legend/PabrikSawit_9.png',
                            iconSize: [20, 20],
                            iconAnchor: [10, 10],
                            popupAnchor: [0, -10]
                        })
                    });
                },
                onEachFeature: function(feature, layer) {
                    var popupContent = '<table>';
                    if (feature.properties) {
                        for (var key in feature.properties) {
                            popupContent += '<tr><td>' + key + ': </td><td>' + feature.properties[key] + '</td></tr>';
                        }
                    }
                    popupContent += '</table>';
                    layer.bindPopup(popupContent);
                }
            });
            bounds_group.addLayer(layer_PabrikSawit);
            map.addLayer(layer_PabrikSawit);
            var pabrikName = "Pabrik Sawit";
            overlayMaps[pabrikName] = layer_PabrikSawit;
            
            // Create legend for Pabrik Sawit
            var pabrikLegend = L.control({ position: 'bottomleft' });
            pabrikLegend.onAdd = function(map) {
                var div = L.DomUtil.create('div', 'info legend');
                div.innerHTML = '<b>Pabrik Sawit</b><br/>' +
                            '<img src="legend/PabrikSawit_9.png" height="20" style="vertical-align: middle"> Pabrik Sawit';
                return div;
            };
            map._legends[pabrikName] = pabrikLegend;
            
            // Add legend if layer is already visible
            if (map.hasLayer(layer_PabrikSawit)) {
                pabrikLegend.addTo(map);
            }
        }
        
        // Central Point Layer (tambahan baru)
        if (typeof json_CentralPoint_10 !== 'undefined') {
            // Using global utility functions for marker appearance
            
            // Create capacity-based markers
            var layer_CentralPoint = L.featureGroup();
            
            // Store all individual markers for direct access
            var allMarkers = [];
            
            // Process each feature in the GeoJSON
            json_CentralPoint_10.features.forEach(function(feature) {
                var latlng = L.latLng(feature.geometry.coordinates[1], feature.geometry.coordinates[0]);
                var capacity = feature.properties.Kapasitas2 || '0';
                var color = getCapacityColor(capacity);
                var size = getMarkerSize(capacity);
                
                // Create marker
                var marker = L.circleMarker(latlng, {
                    radius: size/2,
                    fillColor: color,
                    color: '#000',
                    weight: 1,
                    opacity: 1,
                    fillOpacity: 0.8,
                    capacity: extractCapacity(capacity),
                    id: feature.properties.id
                });
                
                // Store marker in the allMarkers array
                allMarkers.push(marker);
                
                // Add marker to the feature group
                layer_CentralPoint.addLayer(marker);
                
                // Process feature properties
                if (feature.properties) {
                    // Extract properties
                    var id = feature.properties.id || '-';
                    var company = feature.properties.Company || '-';
                    var provinsi = feature.properties.Provinsi || '-';
                    var kabupaten = feature.properties.Kabupaten || '-';
                    var kapasitas = feature.properties.Kapasitas2 || '-';
                    
                    // Store reference for interaction with charts
                    if (!map._featureReferences.lokasiPabrik) {
                        map._featureReferences.lokasiPabrik = { 
                            byId: {}, 
                            byKapasitasRange: {},
                            byKabupaten: {}
                        };
                    }
                    
                    // Store by ID
                    map._featureReferences.lokasiPabrik.byId[id] = marker;
                    
                    // Store by capacity range
                    var capacity = extractCapacity(kapasitas);
                    var capacityRange = '';
                    
                    if (capacity <= 1000) capacityRange = '≤ 1000 Ton/jam';
                    else if (capacity <= 3000) capacityRange = '1001-3000 Ton/jam';
                    else if (capacity <= 5000) capacityRange = '3001-5000 Ton/jam';
                    else if (capacity <= 7000) capacityRange = '5001-7000 Ton/jam';
                    else capacityRange = '> 7000 Ton/jam';
                    
                    if (!map._featureReferences.lokasiPabrik.byKapasitasRange[capacityRange]) {
                        map._featureReferences.lokasiPabrik.byKapasitasRange[capacityRange] = [];
                    }
                    map._featureReferences.lokasiPabrik.byKapasitasRange[capacityRange].push(marker);
                    
                    // Store by Kabupaten
                    if (!map._featureReferences.lokasiPabrik.byKabupaten[kabupaten]) {
                        map._featureReferences.lokasiPabrik.byKabupaten[kabupaten] = [];
                    }
                    map._featureReferences.lokasiPabrik.byKabupaten[kabupaten].push(marker);
                    
                    // Fix photo path - simpler approach that just replaces backslashes
                    var photoPath = '';
                    if (feature.properties.Photo) {
                        // For debugging - output the path to console
                        console.log("Original photo path:", feature.properties.Photo);
                        
                        if (feature.properties.Photo.includes('D:\\')) {
                            // This is an absolute Windows path, extract just the filename
                            var parts = feature.properties.Photo.split('\\');
                            var filename = parts[parts.length - 1];
                            photoPath = filename; // Just use the filename
                        } else {
                            // This is already a relative path or just a filename
                            photoPath = feature.properties.Photo.replace(/\\/g, '/');
                            
                            // Remove "data/photo/" if it exists, we'll add it back in the img tag
                            photoPath = photoPath.replace(/^data\/photo\//, '');
                        }
                        
                        console.log("Processed photo path:", photoPath);
                    }
                    
                    // Create a styled popup with the photo
                    var popupContent = '<div style="font-family: Arial, sans-serif; min-width: 250px;">' +
                        '<h3 style="margin: 5px 0; color: #2c3e50; border-bottom: 1px solid #eee; padding-bottom: 5px;">' + id + '</h3>';
                        
                    // Add photo if available - hardcode the path to data/photo/
                    if (photoPath) {
                        popupContent += '<div style="text-align: center; margin: 10px 0;">' +
                            '<img src="data/photo/' + photoPath + '" style="max-width: 100%; max-height: 150px; border-radius: 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);" ' +
                            'onerror="console.error(\'Image failed to load:\', this.src); this.src=\'data/images/no-image.png\'; this.onerror=null;" ' +
                            'alt="Location Photo">' +
                            '</div>';
                    }
                    
                    // Add details table
                    popupContent += '<table style="width: 100%; border-collapse: collapse;">' +
                        '<tr style="background-color: #f9f9f9;"><td style="padding: 6px; font-weight: bold; color: #333;">Company:</td><td style="padding: 6px;">' + company + '</td></tr>' +
                        '<tr><td style="padding: 6px; font-weight: bold; color: #333;">Provinsi:</td><td style="padding: 6px;">' + provinsi + '</td></tr>' +
                        '<tr style="background-color: #f9f9f9;"><td style="padding: 6px; font-weight: bold; color: #333;">Kabupaten:</td><td style="padding: 6px;">' + kabupaten + '</td></tr>' +
                        '<tr><td style="padding: 6px; font-weight: bold; color: #333;">Kapasitas:</td><td style="padding: 6px;">' + kapasitas + '</td></tr>' +
                        '<tr style="background-color: #f9f9f9;"><td style="padding: 6px; font-weight: bold; color: #333;">Koordinat:</td><td style="padding: 6px;">' + 
                            feature.properties.latitude + ', ' + feature.properties.longitude + '</td></tr>' +
                        '</table>' +
                    '</div>';
                    
                    marker.bindPopup(popupContent, {
                        maxWidth: 300,
                        className: 'custom-popup'
                    });
                }
            });
            
            bounds_group.addLayer(layer_CentralPoint);
            map.addLayer(layer_CentralPoint);
            
            var layerName = "Lokasi Pabrik";
            overlayMaps[layerName] = layer_CentralPoint;
                        
            bounds_group.addLayer(layer_CentralPoint);
            map.addLayer(layer_CentralPoint);
            
            var layerName = "Lokasi Pabrik";
            overlayMaps[layerName] = layer_CentralPoint;
            
            // Create legend for Central Point
            var centralPointLegend = L.control({ position: 'bottomleft' });
            centralPointLegend.onAdd = function(map) {
                var div = L.DomUtil.create('div', 'info legend');
                div.innerHTML = '<b>Lokasi Pabrik (Kapasitas)</b><br/>';
                
                // Add legend items for capacity ranges
                var ranges = [
                    {min: 0, max: 1000, color: '#2c7bb6', label: '≤ 1000 Ton/jam'},
                    {min: 1001, max: 3000, color: '#abd9e9', label: '1001-3000 Ton/jam'},
                    {min: 3001, max: 5000, color: '#ffffbf', label: '3001-5000 Ton/jam'},
                    {min: 5001, max: 7000, color: '#fdae61', label: '5001-7000 Ton/jam'},
                    {min: 7001, max: Infinity, color: '#d7191c', label: '> 7000 Ton/jam'}
                ];
                
                for (var i = 0; i < ranges.length; i++) {
                    div.innerHTML += 
                        '<div style="display:flex;align-items:center;margin:3px 0;">' +
                        '<div style="background:' + ranges[i].color + ';width:15px;height:15px;border-radius:50%;margin-right:5px;border:1px solid #000"></div> ' +
                        ranges[i].label + '</div>';
                }
                
                return div;
            };
            map._legends[layerName] = centralPointLegend;
            
            // Add legend if layer is already visible
            if (map.hasLayer(layer_CentralPoint)) {
                centralPointLegend.addTo(map);
            }
        }
        
        // BLOK A Layer
        if (typeof json_BLOKA_1 !== 'undefined') {
            var layer_BLOKA_1 = L.geoJson(json_BLOKA_1, {
                attribution: '',
                interactive: true,
                style: {
                    color: 'rgba(35,35,35,1.0)',
                    fillColor: 'rgba(213,180,60,1.0)',
                    weight: 1,
                    opacity: 1,
                    fillOpacity: 0.8
                },
                onEachFeature: function(feature, layer) {
                    layer.bindPopup('<table><tr><td>Blok: </td><td>' + feature.properties.Blok + '</td></tr></table>');
                }
            });
            bounds_group.addLayer(layer_BLOKA_1);
            map.addLayer(layer_BLOKA_1);
            var blokName = "Blok A";
            overlayMaps[blokName] = layer_BLOKA_1;
            
            // Create legend for BLOK A
            var blokLegend = L.control({ position: 'bottomleft' });
            blokLegend.onAdd = function(map) {
                var div = L.DomUtil.create('div', 'info legend');
                div.innerHTML = '<b>Blok A</b><br/>' +
                            '<div style="background:rgba(213,180,60,1.0);width:20px;height:12px;display:inline-block;margin-right:6px;"></div> Blok A';
                return div;
            };
            map._legends[blokName] = blokLegend;
            
            // Add legend if layer is already visible
            if (map.hasLayer(layer_BLOKA_1)) {
                blokLegend.addTo(map);
            }
        }
        
        // Pokok Sawit Plot Layers
        var plotLayers = [
            { json: window.json_pokoksawitplot1_6, name: "Pokok Sawit Plot 1", color: 'rgba(255,127,0,1.0)' },
            { json: window.json_pokoksawitplot2_5, name: "Pokok Sawit Plot 2", color: 'rgba(196,60,57,1.0)' },
            { json: window.json_pokoksawitplot3_4, name: "Pokok Sawit Plot 3", color: 'rgba(162,255,0,1.0)' },
            { json: window.json_pokoksawitplot4_3, name: "Pokok Sawit Plot 4", color: 'rgba(227,26,28,1.0)' },
            { json: window.json_pokoksawitplot5_2, name: "Pokok Sawit Plot 5", color: 'rgba(232,113,141,1.0)' }
        ];
        
        plotLayers.forEach(function(plotData) {
            if (typeof plotData.json !== 'undefined') {
                var layer = L.geoJson(plotData.json, {
                    attribution: '',
                    interactive: true,
                    pointToLayer: function(feature, latlng) {
                        return L.circleMarker(latlng, {
                            radius: 4.0,
                            opacity: 1,
                            color: 'rgba(35,35,35,1.0)',
                            fillOpacity: 1,
                            fillColor: plotData.color
                        });
                    },
                    onEachFeature: function(feature, layer) {
                        if (feature.properties && feature.properties.Id) {
                            layer.bindPopup('<table><tr><td>ID: </td><td>' + feature.properties.Id + '</td></tr></table>');
                        }
                    }
                });
                
                bounds_group.addLayer(layer);
                map.addLayer(layer);
                overlayMaps[plotData.name] = layer;
                
                // Store the layer reference in the plotData object for later use
                plotData.layer = layer;
                
                // Create legend for plot
                var plotLegend = L.control({ position: 'bottomleft' });
                plotLegend.onAdd = function(map) {
                    var div = L.DomUtil.create('div', 'info legend');
                    div.innerHTML = '<b>' + plotData.name + '</b><br/>' +
                                '<div style="background:' + plotData.color + ';border:1px solid rgba(35,35,35,1.0);border-radius:50%;width:10px;height:10px;display:inline-block;margin-right:6px;"></div> ' + plotData.name;
                    return div;
                };
                map._legends[plotData.name] = plotLegend;
                
                // Add legend if layer is already visible
                if (map.hasLayer(layer)) {
                    plotLegend.addTo(map);
                }
            }
        });
        
        // Reorder overlayMaps to put Lokasi Pabrik above PTPN V layers
        orderedOverlayMaps = {};
        
        // First add Lokasi Pabrik if it exists
        if (overlayMaps["Lokasi Pabrik"]) {
            orderedOverlayMaps["Lokasi Pabrik"] = overlayMaps["Lokasi Pabrik"];
        }
        
        // Add Pabrik Sawit if it exists
        if (overlayMaps["Pabrik Sawit"]) {
            orderedOverlayMaps["Pabrik Sawit"] = overlayMaps["Pabrik Sawit"];
        }
        
        // Then add all other layers
        for (var key in overlayMaps) {
            if (key !== "Lokasi Pabrik" && key !== "Pabrik Sawit") {
                orderedOverlayMaps[key] = overlayMaps[key];
            }
        }
        
        // Create layer control with the reordered overlay maps
        var layerControl = L.control.layers(baseLayers, orderedOverlayMaps).addTo(map);
        map._layerControl = layerControl;
        
        // Rearrange layers to ensure point layers are on top
        function rearrangeLayers() {
            // First, remove all layers
            if (layer_BLOKA_1) map.removeLayer(layer_BLOKA_1);
            if (layer_PTPNV_outline) map.removeLayer(layer_PTPNV_outline);
            if (layer_PTPNV_usia) map.removeLayer(layer_PTPNV_usia);
            if (layer_PTPNV_produksi) map.removeLayer(layer_PTPNV_produksi);
            
            // Add polygon/area layers first (they go to the bottom)
            if (layer_BLOKA_1) layer_BLOKA_1.addTo(map);
            if (layer_PTPNV_outline) layer_PTPNV_outline.addTo(map);
            if (layer_PTPNV_usia && map.hasLayer(layer_PTPNV_usia)) layer_PTPNV_usia.addTo(map);
            if (layer_PTPNV_produksi && map.hasLayer(layer_PTPNV_produksi)) layer_PTPNV_produksi.addTo(map);
            
            // Add point layers last (they go to the top)
            // For plot layers, re-add only if they were already visible
            plotLayers.forEach(function(plotData) {
                if (typeof plotData.layer !== 'undefined' && map.hasLayer(plotData.layer)) {
                    map.removeLayer(plotData.layer);
                    plotData.layer.addTo(map);
                }
            });
            
            // Always ensure marker layers are on top
            if (layer_PabrikSawit) {
                map.removeLayer(layer_PabrikSawit);
                layer_PabrikSawit.addTo(map);
            }
            
            if (layer_CentralPoint) {
                map.removeLayer(layer_CentralPoint);
                layer_CentralPoint.addTo(map);
            }
            
            // Custom markers group should always be on top
            markerGroup.bringToFront();
        }
        
        // Call the rearrangement function
        rearrangeLayers();
        
        // Add event listeners to maintain layer order when toggling layers
        map.on('overlayadd', function(e) {
            // Delay slightly to ensure the layer is fully added
            setTimeout(rearrangeLayers, 100);
        });
        
        // Set batas peta berdasarkan layer
        if (!bounds_group.getBounds().isValid()) {
            // Jika tidak ada layer valid, gunakan default view
            map.setView([0.6918, 100.6694], 12);
        } else {
            map.fitBounds(bounds_group.getBounds());
        }
    }
    
    // === 6. Fungsi Ambil Data dari MySQL/API (tetap dipertahankan) ===
    function loadMarkers() {
        fetch("get_data.php")
        .then(response => response.json())
        .then(data => {
            markerGroup.clearLayers(); // Hapus marker sebelumnya
            data.forEach(item => {
                let marker = L.marker([parseFloat(item.latitude), parseFloat(item.longitude)])
                    .bindPopup(`
                        <b>Lab ID:</b> ${item.labId} <br>
                        <b>Blok:</b> ${item.blok} <br>
                        <b>Nomor Plot:</b> ${item.nomorPlot} <br>
                        <button class="route-btn" data-lat="${item.latitude}" data-lon="${item.longitude}">Tampilkan Rute</button>
                    `);
                markerGroup.addLayer(marker);
            });
        })
        .catch(error => {
            console.error("Error:", error);
            // Jika gagal, cek localStorage sebagai fallback
            let selectedLocation = JSON.parse(localStorage.getItem("selectedLocation"));
            if (selectedLocation) {
                let marker = L.marker([selectedLocation.lat, selectedLocation.lng])
                    .bindPopup(`Lokasi yang dipilih<br>Lat: ${selectedLocation.lat}<br>Lng: ${selectedLocation.lng}`)
                    .openPopup();
                markerGroup.addLayer(marker);
                map.setView([selectedLocation.lat, selectedLocation.lng], 15);
            }
        });
    }

    // === 7. Fungsi Menampilkan Rute ke Lokasi di Google Maps ===
    function showRoute(lat, lon) {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(position => {
                let userLat = position.coords.latitude;
                let userLon = position.coords.longitude;
                let googleMapsUrl = `https://www.google.com/maps/dir/${userLat},${userLon}/${lat},${lon}/`;
                window.open(googleMapsUrl, "_blank");
            }, () => {
                alert("Lokasi Anda tidak dapat ditemukan!");
            });
        } else {
            alert("Geolocation tidak didukung di browser Anda.");
        }
    }

    // === 8. Event Listener untuk Tombol "Tampilkan Rute" ===
    document.addEventListener("click", function (event) {
        if (event.target.classList.contains("route-btn")) {
            let lat = event.target.getAttribute("data-lat");
            let lon = event.target.getAttribute("data-lon");
            showRoute(parseFloat(lat), parseFloat(lon));
        }
    });

    // === 9. Fungsi Pencarian Lokasi ===
    function searchLocation() {
        let query = document.getElementById("search-input").value.toLowerCase();

        fetch("get_data.php")
        .then(response => response.json())
        .then(data => {
            let found = data.find(item =>
                (item.nomorPlot && item.nomorPlot.toLowerCase().includes(query)) ||
                (item.blok && item.blok.toLowerCase().includes(query)) ||
                (item.labId && item.labId.toLowerCase().includes(query))
            );

            if (found) {
                map.setView([parseFloat(found.latitude), parseFloat(found.longitude)], 15);
                L.popup()
                    .setLatLng([parseFloat(found.latitude), parseFloat(found.longitude)])
                    .setContent(`
                        <b>Lab ID:</b> ${found.labId} <br>
                        <b>Blok:</b> ${found.blok} <br>
                        <b>Nomor Plot:</b> ${found.nomorPlot} <br>
                        <button class="route-btn" data-lat="${found.latitude}" data-lon="${found.longitude}">Tampilkan Rute</button>
                    `)
                    .openOn(map);
            } else {
                // Pencarian dengan Nominatim OpenStreetMap jika tidak ditemukan di data lokal
                fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${query}`)
                    .then(response => response.json())
                    .then(locations => {
                        if (locations.length > 0) {
                            let location = locations[0];
                            map.setView([location.lat, location.lon], 13);
                            L.popup()
                                .setLatLng([location.lat, location.lon])
                                .setContent(`<b>Lokasi:</b> ${location.display_name}`)
                                .openOn(map);
                        } else {
                            alert("Lokasi tidak ditemukan.");
                        }
                    });
            }
        })
        .catch(error => {
            console.error("Error:", error);
            // Fallback ke pencarian OpenStreetMap jika get_data.php gagal
            fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${query}`)
                .then(response => response.json())
                .then(locations => {
                    if (locations.length > 0) {
                        let location = locations[0];
                        map.setView([location.lat, location.lon], 13);
                        L.popup()
                            .setLatLng([location.lat, location.lon])
                            .setContent(`<b>Lokasi:</b> ${location.display_name}`)
                            .openOn(map);
                    } else {
                        alert("Lokasi tidak ditemukan.");
                    }
                });
        });
    }

    // === 10. Event Listener untuk Pencarian ===
    document.getElementById("search-btn").addEventListener("click", searchLocation);
    document.getElementById("search-input").addEventListener("keypress", function (e) {
        if (e.key === "Enter") {
            searchLocation();
        }
    });

    // === 11. Event Listener untuk Dropdown Basemap ===
    document.getElementById("basemapSelect").addEventListener("change", function() {
        var selectedLayer = this.value;
        
        // Hapus semua base layers
        for (var key in baseLayers) {
            map.removeLayer(baseLayers[key]);
        }
        
        // Tambahkan layer yang dipilih
        baseLayers[selectedLayer].addTo(map);
    });

    // === 12. Load GeoJSON Layers dan Marker ===
    loadGeoJSONLayers();
    loadMarkers();

    // === 13. Refresh marker setiap interval waktu ===
    setInterval(loadMarkers, 30000); // Refresh setiap 30 detik
    
    // === 14. Layer Opacity Control ===
    
    // Function to update the layer dropdown options
    function updateLayerSelect() {
        var layerSelect = document.getElementById('layerSelect');
        var currentValue = layerSelect.value;
        
        // Clear existing options except the first one
        while (layerSelect.options.length > 1) {
            layerSelect.remove(1);
        }
        
        // Add option for each visible layer
        for (var key in orderedOverlayMaps) {
            if (map.hasLayer(orderedOverlayMaps[key])) {
                var option = document.createElement('option');
                option.value = key;
                option.text = key;
                layerSelect.add(option);
                
                // Store original opacity if not already stored
                if (!map._layerOpacities[key]) {
                    // Different layer types have opacity in different properties
                    var layer = orderedOverlayMaps[key];
                    
                    if (layer.options && layer.options.fillOpacity !== undefined) {
                        // For polygons
                        map._layerOpacities[key] = {
                            fillOpacity: layer.options.fillOpacity,
                            opacity: layer.options.opacity || 1
                        };
                    } else if (layer.options && layer.options.opacity !== undefined) {
                        // For other layers
                        map._layerOpacities[key] = {
                            opacity: layer.options.opacity
                        };
                    } else if (layer instanceof L.LayerGroup) {
                        // For layer groups, we need to check the first layer
                        var firstLayer = null;
                        layer.eachLayer(function(l) {
                            if (!firstLayer) firstLayer = l;
                        });
                        
                        if (firstLayer && firstLayer.options) {
                            map._layerOpacities[key] = {
                                fillOpacity: firstLayer.options.fillOpacity,
                                opacity: firstLayer.options.opacity || 1
                            };
                        } else {
                            map._layerOpacities[key] = {
                                opacity: 1
                            };
                        }
                    } else {
                        // Default
                        map._layerOpacities[key] = {
                            opacity: 1
                        };
                    }
                }
            }
        }
        
        // Restore selected value if it still exists
        if (currentValue) {
            for (var i = 0; i < layerSelect.options.length; i++) {
                if (layerSelect.options[i].value === currentValue) {
                    layerSelect.selectedIndex = i;
                    break;
                }
            }
        }
        
        // Enable/disable opacity slider based on selection
        var opacitySlider = document.getElementById('opacitySlider');
        if (layerSelect.selectedIndex > 0) {
            opacitySlider.disabled = false;
            
            // Set slider value to current layer opacity
            var selectedLayer = orderedOverlayMaps[layerSelect.value];
            var currentOpacity = getLayerOpacity(selectedLayer) * 100;
            opacitySlider.value = currentOpacity;
            document.getElementById('opacityValue').textContent = Math.round(currentOpacity) + '%';
        } else {
            opacitySlider.disabled = true;
            opacitySlider.value = 100;
            document.getElementById('opacityValue').textContent = '100%';
        }
        
        // Also update the statistics layer dropdown
        updateStatistikLayerSelect();
    }
    
    // Function to get the current opacity of a layer
    function getLayerOpacity(layer) {
        if (!layer) return 1;
        
        if (layer instanceof L.ImageOverlay) {
            return layer.options.opacity || 1;
        } else if (layer instanceof L.Path) {
            return layer.options.fillOpacity || layer.options.opacity || 1;
        } else if (layer instanceof L.LayerGroup || layer instanceof L.FeatureGroup) {
            var opacity = 1;
            layer.eachLayer(function(l) {
                if (l.options && (l.options.opacity || l.options.fillOpacity)) {
                    opacity = l.options.fillOpacity || l.options.opacity;
                    return;
                }
            });
            return opacity;
        } else if (layer instanceof L.Marker) {
            return layer.options.opacity || 1;
        } else if (layer.options && layer.options.opacity) {
            return layer.options.opacity;
        }
        
        return 1;
    }
    
    // Function to set layer opacity
    function setLayerOpacity(layer, opacity) {
        if (!layer) return;
        
        if (layer instanceof L.ImageOverlay) {
            layer.setOpacity(opacity);
        } else if (layer instanceof L.Path) {
            layer.setStyle({
                opacity: opacity,
                fillOpacity: opacity
            });
        } else if (layer instanceof L.LayerGroup || layer instanceof L.FeatureGroup) {
            layer.eachLayer(function(l) {
                if (l instanceof L.Path) {
                    l.setStyle({
                        opacity: opacity,
                        fillOpacity: opacity
                    });
                } else if (l instanceof L.Marker) {
                    // For markers, we can only adjust container opacity
                    if (l._icon) {
                        L.DomUtil.setOpacity(l._icon, opacity);
                    }
                    if (l._shadow) {
                        L.DomUtil.setOpacity(l._shadow, opacity);
                    }
                } else if (l.setOpacity) {
                    l.setOpacity(opacity);
                }
            });
        } else if (layer instanceof L.Marker) {
            // For markers, adjust the DOM element opacity
            if (layer._icon) {
                L.DomUtil.setOpacity(layer._icon, opacity);
            }
            if (layer._shadow) {
                L.DomUtil.setOpacity(layer._shadow, opacity);
            }
        } else if (layer.setOpacity) {
            layer.setOpacity(opacity);
        }
    }
    
    // Layer select change event
    document.getElementById('layerSelect').addEventListener('change', function() {
        var opacitySlider = document.getElementById('opacitySlider');
        
        if (this.selectedIndex > 0) {
            opacitySlider.disabled = false;
            
            // Set slider to current layer opacity
            var selectedLayer = orderedOverlayMaps[this.value];
            var currentOpacity = getLayerOpacity(selectedLayer) * 100;
            opacitySlider.value = currentOpacity;
            document.getElementById('opacityValue').textContent = Math.round(currentOpacity) + '%';
        } else {
            opacitySlider.disabled = true;
            opacitySlider.value = 100;
            document.getElementById('opacityValue').textContent = '100%';
        }
    });
    
    // Opacity slider change event
    document.getElementById('opacitySlider').addEventListener('input', function() {
        var layerSelect = document.getElementById('layerSelect');
        var opacityValue = document.getElementById('opacityValue');
        
        if (layerSelect.selectedIndex > 0) {
            var selectedLayerName = layerSelect.value;
            var selectedLayer = orderedOverlayMaps[selectedLayerName];
            var opacity = parseInt(this.value) / 100;
            
            // Update the opacity display
            opacityValue.textContent = Math.round(opacity * 100) + '%';
            
            // Set the layer opacity
            setLayerOpacity(selectedLayer, opacity);
        }
    });
    
    // Initialize the layer select dropdown after all layers are loaded
    // We need to wait for orderedOverlayMaps to be defined
    var initOpacityControlInterval = setInterval(function() {
        if (typeof orderedOverlayMaps !== 'undefined') {
            updateLayerSelect();
            clearInterval(initOpacityControlInterval);
        }
    }, 500);
    
    // === 15. Statistics Section ===
    var statistikChart = null;
    
    // Function to update the statistics layer dropdown
    function updateStatistikLayerSelect() {
        var statistikLayerSelect = document.getElementById('statistikLayerSelect');
        var currentValue = statistikLayerSelect.value;
        
        // Clear existing options except the first one
        while (statistikLayerSelect.options.length > 1) {
            statistikLayerSelect.remove(1);
        }
        
        // Add option for each available layer (visible or not)
        for (var key in orderedOverlayMaps) {
            var option = document.createElement('option');
            option.value = key;
            option.text = key;
            statistikLayerSelect.add(option);
        }
        
        // Restore selected value if it still exists
        if (currentValue) {
            for (var i = 0; i < statistikLayerSelect.options.length; i++) {
                if (statistikLayerSelect.options[i].value === currentValue) {
                    statistikLayerSelect.selectedIndex = i;
                    generateStatistics(currentValue); // Regenerate statistics for the selected layer
                    break;
                }
            }
        } else {
            // Set "Lokasi Pabrik" as default selection if it exists in dropdown
            for (var i = 0; i < statistikLayerSelect.options.length; i++) {
                if (statistikLayerSelect.options[i].value === "Lokasi Pabrik") {
                    statistikLayerSelect.selectedIndex = i;
                    generateStatistics("Lokasi Pabrik"); // Generate statistics for Lokasi Pabrik
                    break;
                }
            }
        }
    }
    
    // Function to generate statistics for a selected layer
    function generateStatistics(layerName) {
        var layer = orderedOverlayMaps[layerName];
        var statistikInfo = document.getElementById('statistik-info');
        var statistikChartContainer = document.getElementById('statistik-chart');
        
        if (!layer) {
            statistikInfo.innerHTML = '<p class="no-data-message">Silakan pilih layer untuk melihat statistik</p>';
            if (statistikChart) {
                statistikChart.destroy();
                statistikChart = null;
            }
            return;
        }
        
        // First, try to determine what type of layer we're dealing with
        var layerType = '';
        var sourceData = null;
        var features = [];
        
        if (layerName === "PTPN V (outline)" || layerName === "Usia" || layerName === "Produksi") {
            layerType = 'polygon';
            sourceData = json_PTPNV_8;
            features = sourceData.features;
        } else if (layerName === "Lokasi Pabrik") {
            layerType = 'point';
            sourceData = json_CentralPoint_10;
            features = sourceData.features;
        } else if (layerName === "Pabrik Sawit") {
            layerType = 'point';
            sourceData = json_PabrikSawit_9;
            features = sourceData.features;
        } else if (layerName === "Blok A") {
            layerType = 'polygon';
            sourceData = json_BLOKA_1;
            features = sourceData.features;
        } else if (layerName.startsWith("Pokok Sawit Plot")) {
            layerType = 'point';
            var plotNumber = layerName.split(' ').pop();
            var plotDataVar = "json_pokoksawitplot" + plotNumber + "_" + (7 - parseInt(plotNumber));
            sourceData = window[plotDataVar];
            if (sourceData) features = sourceData.features;
        }
        
        if (!features || features.length === 0) {
            statistikInfo.innerHTML = '<p class="no-data-message">Tidak ada data statistik untuk layer ini</p>';
            if (statistikChart) {
                statistikChart.destroy();
                statistikChart = null;
            }
            return;
        }
        
        // Generate different statistics based on layer type
        if (layerType === 'polygon' && layerName.includes("PTPN")) {
            // For PTPN layers, show statistics about Usia, Luas, Produksi
            var totalArea = 0;
            var areaByUsia = {};
            var totalProduksi = 0;
            var produksiSum = 0;
            var produksiCount = 0;
            var usiaSum = 0;
            var usiaCount = 0;
            
            features.forEach(function(feature) {
                var props = feature.properties;
                
                // Area calculation
                if (props.Luas) {
                    totalArea += parseFloat(props.Luas);
                }
                
                // Age categorization
                if (props.Usia) {
                    var usia = parseInt(props.Usia);
                    var usiaRange = '';
                    
                    if (usia <= 5) usiaRange = '0-5 tahun';
                    else if (usia <= 10) usiaRange = '6-10 tahun';
                    else if (usia <= 15) usiaRange = '11-15 tahun';
                    else if (usia <= 20) usiaRange = '16-20 tahun';
                    else usiaRange = '> 20 tahun';
                    
                    if (!areaByUsia[usiaRange]) areaByUsia[usiaRange] = 0;
                    areaByUsia[usiaRange] += props.Luas ? parseFloat(props.Luas) : 0;
                    
                    usiaSum += usia;
                    usiaCount++;
                }
                
                // Production statistics
                if (props.Produksi) {
                    var produksi = parseFloat(props.Produksi);
                    totalProduksi += produksi;
                    produksiSum += produksi;
                    produksiCount++;
                }
            });
            
            // Calculate averages
            var avgUsia = usiaCount > 0 ? (usiaSum / usiaCount).toFixed(1) : 'N/A';
            var avgProduksi = produksiCount > 0 ? (produksiSum / produksiCount).toFixed(1) : 'N/A';
            
            // Create HTML for statistics
            var html = '<table class="statistik-data-table">';
            html += '<tr><th colspan="2">Statistik PTPN V</th></tr>';
            html += '<tr><td>Jumlah Area</td><td>' + features.length + '</td></tr>';
            html += '<tr><td>Total Luas</td><td>' + totalArea.toFixed(2) + ' ha</td></tr>';
            html += '<tr><td>Rata-rata Usia</td><td>' + avgUsia + ' tahun</td></tr>';
            html += '<tr><td>Rata-rata Produksi</td><td>' + avgProduksi + '</td></tr>';
            html += '</table>';
            
            statistikInfo.innerHTML = html;
            
            // Prepare chart data
            var usiaRanges = Object.keys(areaByUsia);
            var areaValues = usiaRanges.map(function(key) { return areaByUsia[key]; });
            
            // Create chart
            if (statistikChart) {
                statistikChart.destroy();
            }
            
            var ctx = document.createElement('canvas');
            ctx.width = 400;
            ctx.height = 200;
            statistikChartContainer.innerHTML = '';
            statistikChartContainer.appendChild(ctx);
            
            statistikChart = new Chart(ctx, {
                type: 'pie',
                data: {
                    labels: usiaRanges,
                    datasets: [{
                        label: 'Luas Area (ha)',
                        data: areaValues,
                        backgroundColor: [
                            '#ffffcc',
                            '#c2e699',
                            '#78c679',
                            '#31a354',
                            '#006837'
                        ],
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'top',
                            labels: {
                                boxWidth: 10,
                                font: {
                                    size: 10
                                }
                            }
                        },
                        title: {
                            display: true,
                            text: 'Distribusi Luas Area berdasarkan Usia',
                            font: {
                                size: 12
                            }
                        }
                    }
                }
            });
            
        } else if (layerType === 'point' && layerName === "Lokasi Pabrik") {
            // For Central Point (Lokasi Pabrik), show statistics about distribution by location and capacity
            var kabupatenCount = {};
            var kapasitasCount = {};
            
            features.forEach(function(feature) {
                var props = feature.properties;
                
                // Count by Kabupaten
                if (props.Kabupaten) {
                    if (!kabupatenCount[props.Kabupaten]) kabupatenCount[props.Kabupaten] = 0;
                    kabupatenCount[props.Kabupaten]++;
                }
                
                // Count by Kapasitas
                if (props.Kapasitas2) {
                    // Extract capacity value for categorization
                    var kapasitasText = props.Kapasitas2;
                    var kapasitasValue = parseInt(kapasitasText.split(' ')[0]);
                    var kapasitasRange = '';
                    
                    if (kapasitasValue <= 1000) kapasitasRange = '≤ 1000 Ton/jam';
                    else if (kapasitasValue <= 3000) kapasitasRange = '1001-3000 Ton/jam';
                    else if (kapasitasValue <= 5000) kapasitasRange = '3001-5000 Ton/jam';
                    else if (kapasitasValue <= 7000) kapasitasRange = '5001-7000 Ton/jam';
                    else kapasitasRange = '> 7000 Ton/jam';
                    
                    if (!kapasitasCount[kapasitasRange]) kapasitasCount[kapasitasRange] = 0;
                    kapasitasCount[kapasitasRange]++;
                }
            });
            
            // Create HTML for statistics
            var html = '<table class="statistik-data-table">';
            html += '<tr><th colspan="2">Statistik Lokasi Pabrik</th></tr>';
            html += '<tr><td>Jumlah Pabrik</td><td>' + features.length + '</td></tr>';
            html += '</table>';
            
            html += '<table class="statistik-data-table">';
            html += '<tr><th colspan="2">Distribusi berdasarkan Kabupaten</th></tr>';
            for (var kabupaten in kabupatenCount) {
                html += '<tr><td>' + kabupaten + '</td><td>' + kabupatenCount[kabupaten] + '</td></tr>';
            }
            html += '</table>';
            
            statistikInfo.innerHTML = html;
            
            // Prepare chart data for capacity
            var kapasitasRanges = Object.keys(kapasitasCount);
            var kapasitasValues = kapasitasRanges.map(function(key) { return kapasitasCount[key]; });
            
            // Create chart
            if (statistikChart) {
                statistikChart.destroy();
            }
            
            var ctx = document.createElement('canvas');
            ctx.width = 400;
            ctx.height = 200;
            statistikChartContainer.innerHTML = '';
            statistikChartContainer.appendChild(ctx);
            
            statistikChart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: kapasitasRanges,
                    datasets: [{
                        label: 'Jumlah Pabrik',
                        data: kapasitasValues,
                        backgroundColor: [
                            '#2c7bb6',  // ≤ 1000
                            '#abd9e9',  // 1001-3000
                            '#ffffbf',  // 3001-5000
                            '#fdae61',  // 5001-7000
                            '#d7191c'   // > 7000
                        ],
                        borderWidth: 1,
                        borderColor: '#000'
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: false
                        },
                        title: {
                            display: true,
                            text: 'Distribusi Pabrik berdasarkan Kapasitas',
                            font: {
                                size: 12
                            }
                        },
                        tooltip: {
                            callbacks: {
                                footer: function(tooltipItems) {
                                    return 'Klik untuk melihat di peta';
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: {
                                font: {
                                    size: 10
                                }
                            }
                        },
                        y: {
                            ticks: {
                                font: {
                                    size: 10
                                }
                            }
                        }
                    },
                    onClick: function(e, elements) {
                        if (elements.length > 0) {
                            var clickedIndex = elements[0].index;
                            var clickedLabel = kapasitasRanges[clickedIndex];
                            
                            // Reset all markers to original state
                            resetAllMarkers();
                            
                            // Highlight markers in the clicked range
                            highlightMarkersByCapacityRange(clickedLabel);
                            
                            // Update chart appearance
                            var dataset = statistikChart.data.datasets[0];
                            var originalColors = ['#2c7bb6', '#abd9e9', '#ffffbf', '#fdae61', '#d7191c'];
                            
                            // Make non-selected bars semi-transparent
                            dataset.backgroundColor = originalColors.map(function(color, i) {
                                return i === clickedIndex ? color : color + '80'; // Add 50% transparency
                            });
                            
                            statistikChart.update();
                        } else {
                            // Reset markers and chart if clicked outside elements
                            resetAllMarkers();
                            
                            // Reset chart appearance
                            var dataset = statistikChart.data.datasets[0];
                            dataset.backgroundColor = ['#2c7bb6', '#abd9e9', '#ffffbf', '#fdae61', '#d7191c'];
                            statistikChart.update();
                        }
                    }
                }
            });
            
            // Create second chart for Kabupaten distribution
            var kabupatenRanges = Object.keys(kabupatenCount);
            var kabupatenValues = kabupatenRanges.map(function(key) { return kabupatenCount[key]; });
            
            var secondCanvas = document.createElement('canvas');
            secondCanvas.width = 400;
            secondCanvas.height = 200;
            secondCanvas.className = 'second-chart';
            statistikChartContainer.appendChild(secondCanvas);
            
            var kabupatenChart = new Chart(secondCanvas, {
                type: 'pie',
                data: {
                    labels: kabupatenRanges,
                    datasets: [{
                        data: kabupatenValues,
                        backgroundColor: [
                            '#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', 
                            '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'
                        ],
                        borderWidth: 1,
                        borderColor: '#fff'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'right',
                            labels: {
                                boxWidth: 10,
                                font: {
                                    size: 9
                                }
                            }
                        },
                        title: {
                            display: true,
                            text: 'Distribusi Pabrik berdasarkan Kabupaten',
                            font: {
                                size: 12
                            }
                        },
                        tooltip: {
                            callbacks: {
                                footer: function(tooltipItems) {
                                    return 'Klik untuk melihat di peta';
                                }
                            }
                        }
                    },
                    onClick: function(e, elements) {
                        if (elements.length > 0) {
                            var clickedIndex = elements[0].index;
                            var clickedLabel = kabupatenRanges[clickedIndex];
                            
                            // Reset all markers to original state
                            resetAllMarkers();
                            
                            // Highlight markers in the clicked kabupaten
                            highlightMarkersByKabupaten(clickedLabel);
                            
                            // Update chart appearance to highlight selected segment
                            var dataset = kabupatenChart.data.datasets[0];
                            var originalColors = [
                                '#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', 
                                '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'
                            ];
                            
                            // Make non-selected segments semi-transparent
                            dataset.backgroundColor = originalColors.map(function(color, i) {
                                return i === clickedIndex ? color : color + '80'; // Add 50% transparency
                            });
                            
                            kabupatenChart.update();
                        } else {
                            // Reset markers and chart if clicked outside elements
                            resetAllMarkers();
                            
                            // Reset chart appearance
                            var dataset = kabupatenChart.data.datasets[0];
                            dataset.backgroundColor = [
                                '#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', 
                                '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'
                            ];
                            kabupatenChart.update();
                        }
                    }
                }
            });
            
        } else if (layerName === "Usia") {
            // For Usia layer - specific stats about age distribution
            var usiaDistribution = {};
            var totalPolygons = features.length;
            var totalLuas = 0;
            var avgUsia = 0;
            var usiaSum = 0;
            var usiaCount = 0;
            
            features.forEach(function(feature) {
                var props = feature.properties;
                if (props.Usia) {
                    var usia = parseInt(props.Usia);
                    var usiaRange = '';
                    
                    if (usia <= 5) usiaRange = '0-5 tahun';
                    else if (usia <= 10) usiaRange = '6-10 tahun';
                    else if (usia <= 15) usiaRange = '11-15 tahun';
                    else if (usia <= 20) usiaRange = '16-20 tahun';
                    else usiaRange = '> 20 tahun';
                    
                    if (!usiaDistribution[usiaRange]) usiaDistribution[usiaRange] = 0;
                    usiaDistribution[usiaRange]++;
                    
                    usiaSum += usia;
                    usiaCount++;
                }
                
                if (props.Luas) {
                    totalLuas += parseFloat(props.Luas);
                }
            });
            
            avgUsia = usiaCount > 0 ? (usiaSum / usiaCount).toFixed(1) : 'N/A';
            
            // Create HTML for statistics
            var html = '<table class="statistik-data-table">';
            html += '<tr><th colspan="2">Statistik Umur Tanaman</th></tr>';
            html += '<tr><td>Jumlah Area</td><td>' + totalPolygons + '</td></tr>';
            html += '<tr><td>Total Luas</td><td>' + totalLuas.toFixed(2) + ' ha</td></tr>';
            html += '<tr><td>Rata-rata Usia</td><td>' + avgUsia + ' tahun</td></tr>';
            html += '</table>';
            
            html += '<table class="statistik-data-table">';
            html += '<tr><th>Kelompok Usia</th><th>Jumlah Area</th></tr>';
            for (var range in usiaDistribution) {
                html += '<tr><td>' + range + '</td><td>' + usiaDistribution[range] + '</td></tr>';
            }
            html += '</table>';
            
            statistikInfo.innerHTML = html;
            
            // Create chart for age distribution
            if (statistikChart) {
                statistikChart.destroy();
            }
            
            var ctx = document.createElement('canvas');
            ctx.width = 400;
            ctx.height = 200;
            statistikChartContainer.innerHTML = '';
            statistikChartContainer.appendChild(ctx);
            
            var usiaRanges = Object.keys(usiaDistribution);
            var usiaValues = usiaRanges.map(function(key) { return usiaDistribution[key]; });
            
            statistikChart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: usiaRanges,
                    datasets: [{
                        label: 'Jumlah Area',
                        data: usiaValues,
                        backgroundColor: [
                            '#ffffcc',
                            '#c2e699',
                            '#78c679',
                            '#31a354',
                            '#006837'
                        ],
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: false
                        },
                        title: {
                            display: true,
                            text: 'Distribusi Area berdasarkan Usia Tanaman',
                            font: {
                                size: 12
                            }
                        },
                        tooltip: {
                            callbacks: {
                                footer: function(tooltipItems) {
                                    return 'Klik untuk melihat di peta';
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: {
                                font: {
                                    size: 10
                                }
                            }
                        },
                        y: {
                            ticks: {
                                font: {
                                    size: 10
                                }
                            }
                        }
                    },
                    onClick: function(e, elements) {
                        if (elements.length > 0) {
                            var clickedIndex = elements[0].index;
                            var clickedLabel = usiaRanges[clickedIndex];
                            
                            // Filter polygon layer by age range
                            filterPolygonsByUsia(clickedLabel);
                            
                            // Update chart appearance
                            var dataset = statistikChart.data.datasets[0];
                            var originalColors = ['#ffffcc', '#c2e699', '#78c679', '#31a354', '#006837'];
                            
                            // Make non-selected bars semi-transparent
                            dataset.backgroundColor = originalColors.map(function(color, i) {
                                return i === clickedIndex ? color : color + '80'; // Add 50% transparency
                            });
                            
                            statistikChart.update();
                        } else {
                            // Reset filters if clicked outside elements
                            resetPolygonFilters();
                            
                            // Reset chart appearance
                            var dataset = statistikChart.data.datasets[0];
                            dataset.backgroundColor = ['#ffffcc', '#c2e699', '#78c679', '#31a354', '#006837'];
                            statistikChart.update();
                        }
                    }
                }
            });
            
        } else if (layerName === "Produksi") {
            // For Produksi layer - specific stats about production distribution
            var produksiDistribution = {};
            var totalPolygons = features.length;
            var totalLuas = 0;
            var produksiSum = 0;
            var produksiCount = 0;
            var produksiValues = [];
            
            features.forEach(function(feature) {
                var props = feature.properties;
                if (props.Produksi != null) {
                    var produksi = parseFloat(props.Produksi);
                    if (!isNaN(produksi)) {
                        produksiValues.push(produksi);
                        produksiSum += produksi;
                        produksiCount++;
                        
                        // Create production range categories
                        var produksiRange = '';
                        if (produksi <= 20) produksiRange = '≤ 20';
                        else if (produksi <= 25) produksiRange = '21-25';
                        else if (produksi <= 30) produksiRange = '26-30';
                        else produksiRange = '> 30';
                        
                        if (!produksiDistribution[produksiRange]) produksiDistribution[produksiRange] = 0;
                        produksiDistribution[produksiRange]++;
                    }
                }
                
                if (props.Luas) {
                    totalLuas += parseFloat(props.Luas);
                }
            });
            
            // Calculate statistics
            var avgProduksi = produksiCount > 0 ? (produksiSum / produksiCount).toFixed(1) : 'N/A';
            produksiValues.sort(function(a, b) { return a - b; });
            var minProduksi = produksiValues.length > 0 ? produksiValues[0].toFixed(1) : 'N/A';
            var maxProduksi = produksiValues.length > 0 ? produksiValues[produksiValues.length - 1].toFixed(1) : 'N/A';
            var medianProduksi = 'N/A';
            if (produksiValues.length > 0) {
                var mid = Math.floor(produksiValues.length / 2);
                medianProduksi = produksiValues.length % 2 === 0 
                    ? ((produksiValues[mid-1] + produksiValues[mid]) / 2).toFixed(1)
                    : produksiValues[mid].toFixed(1);
            }
            
            // Create HTML for statistics
            var html = '<table class="statistik-data-table">';
            html += '<tr><th colspan="2">Statistik Produksi Tanaman</th></tr>';
            html += '<tr><td>Jumlah Area</td><td>' + totalPolygons + '</td></tr>';
            html += '<tr><td>Total Luas</td><td>' + totalLuas.toFixed(2) + ' ha</td></tr>';
            html += '<tr><td>Rata-rata Produksi</td><td>' + avgProduksi + '</td></tr>';
            html += '<tr><td>Produksi Minimum</td><td>' + minProduksi + '</td></tr>';
            html += '<tr><td>Produksi Median</td><td>' + medianProduksi + '</td></tr>';
            html += '<tr><td>Produksi Maksimum</td><td>' + maxProduksi + '</td></tr>';
            html += '</table>';
            
            html += '<table class="statistik-data-table">';
            html += '<tr><th>Nilai Produksi</th><th>Jumlah Area</th></tr>';
            for (var range in produksiDistribution) {
                html += '<tr><td>' + range + '</td><td>' + produksiDistribution[range] + '</td></tr>';
            }
            html += '</table>';
            
            statistikInfo.innerHTML = html;
            
            // Create chart for production distribution
            if (statistikChart) {
                statistikChart.destroy();
            }
            
            var ctx = document.createElement('canvas');
            ctx.width = 400;
            ctx.height = 200;
            statistikChartContainer.innerHTML = '';
            statistikChartContainer.appendChild(ctx);
            
            var produksiRanges = Object.keys(produksiDistribution);
            var countValues = produksiRanges.map(function(key) { return produksiDistribution[key]; });
            
            statistikChart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: produksiRanges,
                    datasets: [{
                        label: 'Jumlah Area',
                        data: countValues,
                        backgroundColor: [
                            '#ffeda0',
                            '#fc4e2a',
                            '#bd0026',
                            '#800026'
                        ],
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: false
                        },
                        title: {
                            display: true,
                            text: 'Distribusi Area berdasarkan Produksi',
                            font: {
                                size: 12
                            }
                        },
                        tooltip: {
                            callbacks: {
                                footer: function(tooltipItems) {
                                    return 'Klik untuk melihat di peta';
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: {
                                font: {
                                    size: 10
                                }
                            }
                        },
                        y: {
                            ticks: {
                                font: {
                                    size: 10
                                }
                            }
                        }
                    },
                    onClick: function(e, elements) {
                        if (elements.length > 0) {
                            var clickedIndex = elements[0].index;
                            var clickedLabel = produksiRanges[clickedIndex];
                            
                            // Filter polygon layer by production range
                            filterPolygonsByProduction(clickedLabel);
                            
                            // Update chart appearance
                            var dataset = statistikChart.data.datasets[0];
                            var originalColors = ['#ffeda0', '#fc4e2a', '#bd0026', '#800026'];
                            
                            // Make non-selected bars semi-transparent
                            dataset.backgroundColor = originalColors.map(function(color, i) {
                                return i === clickedIndex ? color : color + '80'; // Add 50% transparency
                            });
                            
                            statistikChart.update();
                        } else {
                            // Reset filters if clicked outside elements
                            resetPolygonFilters();
                            
                            // Reset chart appearance
                            var dataset = statistikChart.data.datasets[0];
                            dataset.backgroundColor = ['#ffeda0', '#fc4e2a', '#bd0026', '#800026'];
                            statistikChart.update();
                        }
                    }
                }
            });
            
        } else if (layerType === 'polygon' && layerName === "Blok A") {
            // For Blok A, show simple statistics
            // Create HTML for statistics
            var html = '<table class="statistik-data-table">';
            html += '<tr><th colspan="2">Statistik Blok A</th></tr>';
            html += '<tr><td>Jumlah Blok</td><td>' + features.length + '</td></tr>';
            html += '</table>';
            
            statistikInfo.innerHTML = html;
            
            // Clear chart
            if (statistikChart) {
                statistikChart.destroy();
                statistikChart = null;
            }
            statistikChartContainer.innerHTML = '<p class="no-data-message">Tidak ada data chart untuk layer ini</p>';
            
        } else if (layerType === 'point' && layerName.startsWith("Pokok Sawit Plot")) {
            // For Pokok Sawit Plot, show point distribution
            // Create HTML for statistics
            var html = '<table class="statistik-data-table">';
            html += '<tr><th colspan="2">Statistik ' + layerName + '</th></tr>';
            html += '<tr><td>Jumlah Titik</td><td>' + features.length + '</td></tr>';
            html += '</table>';
            
            statistikInfo.innerHTML = html;
            
            // Clear chart
            if (statistikChart) {
                statistikChart.destroy();
                statistikChart = null;
            }
            
            statistikChartContainer.innerHTML = '<p class="no-data-message">Tidak ada data chart untuk layer ini</p>';
            
        } else {
            // Generic fallback for other layers
            statistikInfo.innerHTML = '<p class="no-data-message">Statistik detail tidak tersedia untuk layer ini</p>';
            
            // Clear chart
            if (statistikChart) {
                statistikChart.destroy();
                statistikChart = null;
            }
            statistikChartContainer.innerHTML = '';
        }
    }
    
    // Add event listener for statistics layer select
    document.getElementById('statistikLayerSelect').addEventListener('change', function() {
        if (this.value) {
            generateStatistics(this.value);
        } else {
            // Reset statistics display
            document.getElementById('statistik-info').innerHTML = '<p class="no-data-message">Silakan pilih layer untuk melihat statistik</p>';
            if (statistikChart) {
                statistikChart.destroy();
                statistikChart = null;
            }
            document.getElementById('statistik-chart').innerHTML = '';
        }
    });
    
    // Initialize statistics section after layers are loaded
    var initStatisticsInterval = setInterval(function() {
        if (typeof orderedOverlayMaps !== 'undefined') {
            updateStatistikLayerSelect();
            clearInterval(initStatisticsInterval);
        }
    }, 500);
    
    // === 16. Statistics Panel Toggle ===
    var statistikSection = document.querySelector('.statistik');
    var toggleButton = document.querySelector('.statistik-toggle');
    var toggleText = document.querySelector('.toggle-text');
    var toggleIcon = document.querySelector('.statistik-toggle i');
    var isExpanded = false;
    
    if (toggleButton && statistikSection) {
        toggleButton.addEventListener('click', function() {
            isExpanded = !isExpanded;
            
            if (isExpanded) {
                statistikSection.style.maxHeight = '500px';
                toggleText.textContent = 'Tutup';
                toggleIcon.className = 'fas fa-chevron-up';
            } else {
                statistikSection.style.maxHeight = '250px';
                toggleText.textContent = 'Perluas';
                toggleIcon.className = 'fas fa-chevron-down';
            }
        });
    }
    
    // === 17. Map and Chart Interaction Functions ===
    
    // Function to reset all markers to their original style and show all markers
    function resetAllMarkers() {
        if (map._featureReferences && map._featureReferences.lokasiPabrik) {
            // Get current layer
            var currentLayer = overlayMaps["Lokasi Pabrik"];
            
            // Check if currently on the map
            var isCurrentlyVisible = false;
            if (currentLayer && map.hasLayer(currentLayer)) {
                isCurrentlyVisible = true;
                map.removeLayer(currentLayer);
            }
            
            // Create a fresh layer with all markers
            var allMarkersLayer = L.featureGroup();
            
            // Add all markers with original styling
            Object.keys(map._featureReferences.lokasiPabrik.byKapasitasRange).forEach(function(range) {
                var markers = map._featureReferences.lokasiPabrik.byKapasitasRange[range];
                
                markers.forEach(function(marker) {
                    // Get original style values
                    var capacity = marker.options.capacity;
                    var color = getCapacityColor(capacity.toString());
                    var size = getMarkerSize(capacity.toString()) / 2;
                    
                    // Create a fresh marker with original styling
                    var newMarker = L.circleMarker(marker.getLatLng(), {
                        radius: size,
                        fillColor: color,
                        color: '#000',
                        weight: 1,
                        opacity: 1,
                        fillOpacity: 0.8,
                        capacity: capacity,
                        id: marker.options.id
                    });
                    
                    // Copy the popup if it exists
                    if (marker.getPopup()) {
                        newMarker.bindPopup(marker.getPopup().getContent(), marker.getPopup().options);
                    }
                    
                    // Add to the layer
                    allMarkersLayer.addLayer(newMarker);
                });
            });
            
            // Update reference in overlayMaps
            overlayMaps["Lokasi Pabrik"] = allMarkersLayer;
            
            // Add to map if it was previously visible
            if (isCurrentlyVisible) {
                allMarkersLayer.addTo(map);
            }
            
            console.log("Reset all markers to original state");
        }
    }
    
    // Function to highlight markers by capacity range by filtering the map
    function highlightMarkersByCapacityRange(rangeLabel) {
        if (map._featureReferences && map._featureReferences.lokasiPabrik && 
            map._featureReferences.lokasiPabrik.byKapasitasRange[rangeLabel]) {
            
            var markers = map._featureReferences.lokasiPabrik.byKapasitasRange[rangeLabel];
            
            // Store the original layer for later reference
            var originalLayer = overlayMaps["Lokasi Pabrik"];
            
            // Remove all markers from map first
            if (originalLayer && map.hasLayer(originalLayer)) {
                map.removeLayer(originalLayer);
            }
            
            // Create a temporary layer just for the filtered markers
            var filteredLayer = L.featureGroup();
            
            markers.forEach(function(marker) {
                // Create a clone of the marker with highlighted style
                var clonedMarker = L.circleMarker(marker.getLatLng(), {
                    radius: marker.options.radius * 1.5,
                    fillColor: marker.options.fillColor,
                    color: '#fff',
                    weight: 2,
                    opacity: 1,
                    fillOpacity: 1,
                    // Copy over any other properties needed
                    capacity: marker.options.capacity,
                    id: marker.options.id
                });
                
                // Copy the popup if it exists
                if (marker.getPopup()) {
                    clonedMarker.bindPopup(marker.getPopup().getContent(), marker.getPopup().options);
                }
                
                // Add to filtered layer
                filteredLayer.addLayer(clonedMarker);
                
                // Flash effect
                flashMarker(clonedMarker);
            });
            
            // Store the filtered layer in the overlayMaps so it can be properly toggled
            overlayMaps["Lokasi Pabrik"] = filteredLayer;
            
            // Add the filtered layer to the map
            filteredLayer.addTo(map);
            
            console.log("Filtered to show", markers.length, "markers in range:", rangeLabel);
        }
    }
    
    // Function to highlight markers by kabupaten by filtering the map
    function highlightMarkersByKabupaten(kabupaten) {
        if (map._featureReferences && map._featureReferences.lokasiPabrik && 
            map._featureReferences.lokasiPabrik.byKabupaten[kabupaten]) {
            
            var markers = map._featureReferences.lokasiPabrik.byKabupaten[kabupaten];
            
            // Store the original layer for later reference
            var originalLayer = overlayMaps["Lokasi Pabrik"];
            
            // Remove all markers from map first
            if (originalLayer && map.hasLayer(originalLayer)) {
                map.removeLayer(originalLayer);
            }
            
            // Create a temporary layer just for the filtered markers
            var filteredLayer = L.featureGroup();
            
            markers.forEach(function(marker) {
                // Create a clone of the marker with highlighted style
                var clonedMarker = L.circleMarker(marker.getLatLng(), {
                    radius: marker.options.radius * 1.5,
                    fillColor: marker.options.fillColor,
                    color: '#fff',
                    weight: 2,
                    opacity: 1,
                    fillOpacity: 1,
                    // Copy over any other properties needed
                    capacity: marker.options.capacity,
                    id: marker.options.id
                });
                
                // Copy the popup if it exists
                if (marker.getPopup()) {
                    clonedMarker.bindPopup(marker.getPopup().getContent(), marker.getPopup().options);
                }
                
                // Add to filtered layer
                filteredLayer.addLayer(clonedMarker);
                
                // Flash effect
                flashMarker(clonedMarker);
            });
            
            // Store the filtered layer in the overlayMaps so it can be properly toggled
            overlayMaps["Lokasi Pabrik"] = filteredLayer;
            
            // Add the filtered layer to the map
            filteredLayer.addTo(map);
            
            console.log("Filtered to show", markers.length, "markers in kabupaten:", kabupaten);
        }
    }
    
    // Function to create a flash effect for highlighted markers
    function flashMarker(marker) {
        var originalRadius = marker.options.radius;
        var flashRadius = originalRadius * 2;
        
        // Create temporary circle for flash effect
        var flashCircle = L.circleMarker(marker.getLatLng(), {
            radius: originalRadius,
            color: '#fff',
            weight: 3,
            opacity: 1,
            fillColor: '#fff',
            fillOpacity: 0.5,
            className: 'flash-circle'  // Use CSS animation
        }).addTo(map);
        
        // Remove the flash circle after animation completes
        setTimeout(function() {
            if (map.hasLayer(flashCircle)) {
                map.removeLayer(flashCircle);
            }
        }, 1000);
    }
    
    // Function to filter polygons by usia (age) range
    function filterPolygonsByUsia(usiaRange) {
        // Store reference to the PTPN layers
        var ptpnUsiaLayer = overlayMaps["Usia"];
        var ptpnOutlineLayer = overlayMaps["PTPN V (outline)"];
        
        if (!ptpnUsiaLayer || !json_PTPNV_8) {
            console.log("Usia layer or data not available");
            return;
        }
        
        // Remove current layers if they exist
        if (ptpnUsiaLayer && map.hasLayer(ptpnUsiaLayer)) {
            map.removeLayer(ptpnUsiaLayer);
        }
        
        // Create new filtered layer
        var filteredLayer = L.geoJson(json_PTPNV_8, {
            filter: function(feature) {
                if (!feature.properties || feature.properties.Usia === undefined) return false;
                
                var usia = parseInt(feature.properties.Usia);
                
                // Match age with the range
                if (usiaRange === '0-5 tahun' && usia <= 5) return true;
                if (usiaRange === '6-10 tahun' && usia > 5 && usia <= 10) return true;
                if (usiaRange === '11-15 tahun' && usia > 10 && usia <= 15) return true;
                if (usiaRange === '16-20 tahun' && usia > 15 && usia <= 20) return true;
                if (usiaRange === '> 20 tahun' && usia > 20) return true;
                
                return false;
            },
            style: function(feature) {
                var usia = feature.properties.Usia;
                return {
                    color: '#000',
                    weight: 1.5,
                    opacity: 1,
                    fillColor: getUsiaColor(usia),
                    fillOpacity: 0.9 // Highlight the filtered polygons
                };
            }
        });
        
        // Replace the layer in overlayMaps
        overlayMaps["Usia"] = filteredLayer;
        
        // Add to map if we were viewing the layer
        filteredLayer.addTo(map);
        
        console.log("Filtered polygons by age range:", usiaRange);
    }
    
    // Function to filter polygons by production value
    function filterPolygonsByProduction(produksiRange) {
        // Store reference to the PTPN layers
        var ptpnProduksiLayer = overlayMaps["Produksi"];
        
        if (!ptpnProduksiLayer || !json_PTPNV_8) {
            console.log("Produksi layer or data not available");
            return;
        }
        
        // Remove current layers if they exist
        if (ptpnProduksiLayer && map.hasLayer(ptpnProduksiLayer)) {
            map.removeLayer(ptpnProduksiLayer);
        }
        
        // Create new filtered layer
        var filteredLayer = L.geoJson(json_PTPNV_8, {
            filter: function(feature) {
                if (!feature.properties || feature.properties.Produksi === undefined) return false;
                
                var produksi = parseFloat(feature.properties.Produksi);
                if (isNaN(produksi)) return false;
                
                // Match production with the range
                if (produksiRange === '≤ 20' && produksi <= 20) return true;
                if (produksiRange === '21-25' && produksi > 20 && produksi <= 25) return true;
                if (produksiRange === '26-30' && produksi > 25 && produksi <= 30) return true;
                if (produksiRange === '> 30' && produksi > 30) return true;
                
                return false;
            },
            style: function(feature) {
                var produksi = parseFloat(feature.properties.Produksi);
                return {
                    color: '#000',
                    weight: 1.5,
                    opacity: 1,
                    fillColor: getProduksiColor(produksi),
                    fillOpacity: 0.9 // Highlight the filtered polygons
                };
            }
        });
        
        // Replace the layer in overlayMaps
        overlayMaps["Produksi"] = filteredLayer;
        
        // Add to map if we were viewing the layer
        filteredLayer.addTo(map);
        
        console.log("Filtered polygons by production range:", produksiRange);
    }
    
    // Function to reset all polygon filters
    function resetPolygonFilters() {
        // Reset Usia layer if it exists
        if (overlayMaps["Usia"]) {
            var currentUsiaLayer = overlayMaps["Usia"];
            var isUsiaVisible = map.hasLayer(currentUsiaLayer);
            
            if (isUsiaVisible) {
                map.removeLayer(currentUsiaLayer);
            }
            
            var newUsiaLayer = L.geoJson(json_PTPNV_8, {
                attribution: '',
                interactive: true,
                style: function(feature) {
                    var usia = feature && feature.properties ? feature.properties.Usia : null;
                    return {
                        color: '#444444',
                        weight: 0.6,
                        opacity: 1,
                        fillColor: getUsiaColor(usia),
                        fillOpacity: 0.8
                    };
                }
            });
            
            overlayMaps["Usia"] = newUsiaLayer;
            
            if (isUsiaVisible) {
                newUsiaLayer.addTo(map);
            }
        }
        
        // Reset Produksi layer if it exists
        if (overlayMaps["Produksi"]) {
            var currentProduksiLayer = overlayMaps["Produksi"];
            var isProduksiVisible = map.hasLayer(currentProduksiLayer);
            
            if (isProduksiVisible) {
                map.removeLayer(currentProduksiLayer);
            }
            
            var newProduksiLayer = L.geoJson(json_PTPNV_8, {
                attribution: '',
                interactive: true,
                style: function(feature) {
                    var p = feature && feature.properties ? feature.properties.Produksi : null;
                    return {
                        color: '#333333',
                        weight: 0.5,
                        fillColor: getProduksiColor(p),
                        fillOpacity: 0.85
                    };
                }
            });
            
            overlayMaps["Produksi"] = newProduksiLayer;
            
            if (isProduksiVisible) {
                newProduksiLayer.addTo(map);
            }
        }
        
        console.log("Reset all polygon filters");
    }
    
    // Helper function for Usia color (copied from the original code)
    function getUsiaColor(u) {
        if (u === null || typeof u === 'undefined' || isNaN(+u)) return '#cccccc';
        var usia = +u;
        return usia > 20 ? '#006837' :
               usia > 15 ? '#31a354' :
               usia > 10 ? '#78c679' :
               usia > 5  ? '#c2e699' :
                           '#ffffcc';
    }
    
    // Helper function for Produksi color
    function getProduksiColor(v) {
        if (v === null || typeof v === 'undefined' || isNaN(+v)) return '#eeeeee';
        v = +v;
        return v > 30 ? '#800026' :
               v > 25 ? '#bd0026' :
               v > 20 ? '#fc4e2a' :
                        '#ffeda0';
    }
});
