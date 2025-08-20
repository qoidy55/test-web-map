/**
 * Custom Leaflet Legend Control
 */
L.Control.Legend = L.Control.extend({
    options: {
        position: 'bottomright',
        title: 'Legenda',
        legends: []
    },

    initialize: function(options) {
        L.Util.setOptions(this, options);
    },

    onAdd: function() {
        const div = L.DomUtil.create('div', 'legend');
        if (this.options.title) {
            const h4 = L.DomUtil.create('h4', '', div);
            h4.innerHTML = this.options.title;
        }
        
        const ul = L.DomUtil.create('ul', '', div);
        this.options.legends.forEach(item => {
            const li = L.DomUtil.create('li', '', ul);
            if (item.imgSrc) {
                const img = L.DomUtil.create('img', '', li);
                img.src = item.imgSrc;
                img.style.width = '20px';
                img.style.height = '20px';
            } else if (item.color) {
                const span = L.DomUtil.create('span', '', li);
                span.style.backgroundColor = item.color;
                span.style.width = '20px';
                span.style.height = '20px';
                span.style.display = 'inline-block';
                span.style.marginRight = '5px';
            }
            li.innerHTML += item.label;
        });
        
        return div;
    }
});

L.control.legend = function(options) {
    return new L.Control.Legend(options);
};