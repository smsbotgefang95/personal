// Photographs are resized WebP copies of the credited Wikimedia Commons files.
const photoLicenses = {
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0",
  "CC0": "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
  "Public domain": "https://creativecommons.org/publicdomain/mark/1.0/",
  "CC BY 2.5": "https://creativecommons.org/licenses/by/2.5",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0"
};

const sightDetails = {
  "Trevi Fountain": {
    "photo": "trevi-fountain",
    "file": "Trevi Fountain - Roma.jpg",
    "author": "NikonZ7II",
    "license": "CC BY-SA 4.0",
    "ticket": "https://fontanaditrevi.vivaticket.it/",
    "ticketLabel": "Official basin access tickets"
  },
  "Colosseum": {
    "photo": "colosseum",
    "file": "Colosseo 2020.jpg",
    "author": "FeaturedPics",
    "license": "CC BY-SA 4.0",
    "ticket": "https://ticketing.colosseo.it/en/"
  },
  "Palatine Hill": {
    "photo": "palatine-hill",
    "file": "Palatine Hill from across the Circus Maximus April 2019.jpg",
    "author": "Lil Herodotus",
    "license": "CC BY-SA 4.0",
    "ticket": "https://ticketing.colosseo.it/en/",
    "ticketLabel": "Official park tickets"
  },
  "Roman Forum": {
    "photo": "roman-forum",
    "file": "Foro Romano Musei Capitolini Roma.jpg",
    "author": "Wolfgang Moroder",
    "license": "CC BY-SA 3.0",
    "ticket": "https://ticketing.colosseo.it/en/",
    "ticketLabel": "Official park tickets"
  },
  "Capitoline Museums": {
    "photo": "capitoline-museums",
    "file": "Roma Campidoglio, Palazzo dei Conservatori, sala Pietro da Cortona.jpg",
    "author": "Wilfredo Rodríguez (Wilfredor)",
    "license": "CC0",
    "ticket": "https://www.museicapitolini.org/en/infopage/biglietti"
  },
  "Piazza Venezia": {
    "photo": "piazza-venezia",
    "file": "2016 Rome - Piazza Venezia.jpg",
    "author": "Jordiferrer",
    "license": "CC BY-SA 4.0"
  },
  "Vatican Museums": {
    "photo": "vatican-museums",
    "file": "The Gallery of Maps.jpg",
    "author": "Valina Tsikalá",
    "license": "CC BY-SA 4.0",
    "ticket": "https://www.museivaticani.va/content/museivaticani/en/organizza-visita/tariffe-e-biglietti.html"
  },
  "Sistine Chapel": {
    "photo": "sistine-chapel",
    "file": "Sistina-interno.jpg",
    "author": "Snowdog",
    "license": "CC BY-SA 3.0",
    "ticket": "https://www.museivaticani.va/content/museivaticani/en/organizza-visita/tariffe-e-biglietti.html",
    "ticketLabel": "Tickets for Vatican Museums · 梵蒂冈博物馆"
  },
  "St Peter’s Basilica": {
    "photo": "st-peters-basilica",
    "file": "Basilica di San Pietro in Vaticano September 2015-1a.jpg",
    "author": "Alvesgaspar",
    "license": "CC BY-SA 4.0",
    "ticket": "https://www.basilicasanpietro.va/en/products",
    "ticketLabel": "Optional basilica reservation"
  },
  "Ponte Sant’Angelo": {
    "photo": "ponte-santangelo",
    "file": "Sant'Angelo bridge, dusk, Rome, Italy.jpg",
    "author": "Jebulon",
    "license": "CC0"
  },
  "Castel Sant’Angelo": {
    "photo": "castel-santangelo",
    "file": "Castel Sant'Angelo at Night.jpg",
    "author": "Livioandronico2013",
    "license": "CC BY-SA 4.0",
    "ticket": "https://direzionemuseiroma.cultura.gov.it/en/museo-nazionale-di-castel-santangelo/"
  },
  "Trastevere": {
    "photo": "trastevere",
    "file": "Santa Maria in Trastevere fountain.jpg",
    "author": "Jensens",
    "license": "Public domain"
  },
  "Pompeii Archaeological Park": {
    "photo": "pompeii-archaeological-park",
    "file": "Aerial image of Pompeii and Mount Vesuvius (view from the southeast).jpg",
    "author": "Carsten Steger",
    "license": "CC BY-SA 4.0",
    "ticket": "https://pompeiisites.org/en/visiting-info/timetables-and-tickets/"
  },
  "Borghese Gallery": {
    "photo": "borghese-gallery",
    "file": "GalleriaBorghese.jpg",
    "author": "MM",
    "license": "Public domain",
    "ticket": "https://galleriaborghese.cultura.gov.it/en/info/"
  },
  "Rialto Bridge": {
    "photo": "rialto-bridge",
    "file": "Rialto 2025 4.jpg",
    "author": "kallerna",
    "license": "CC BY-SA 4.0"
  },
  "Accademia Galleries": {
    "photo": "accademia-galleries",
    "file": "Accademia (Venice).jpg",
    "author": "Didier Descouens",
    "license": "CC BY-SA 4.0",
    "ticket": "https://www.gallerieaccademia.it/en/visit/opening-hours-and-tickets/"
  },
  "Doge’s Palace": {
    "photo": "doges-palace",
    "file": "(Venice) Doge's Palace and campanile of St. Mark's Basilica facing the sea.jpg",
    "author": "Didier Descouens",
    "license": "CC BY-SA 4.0",
    "ticket": "https://muve.vivaticket.it/en/tour/palazzo-ducale/2478"
  },
  "St Mark’s Basilica": {
    "photo": "st-marks-basilica",
    "file": "Venezia Basilica di San Marco Fassade 2.jpg",
    "author": "Zairon",
    "license": "Public domain",
    "ticket": "https://tickets.basilicasanmarco.it/en/"
  },
  "Grand Canal": {
    "photo": "grand-canal",
    "file": "View of the Grand Canal from Rialto to Ca'Foscari.jpg",
    "author": "Didier Descouens",
    "license": "CC BY-SA 4.0"
  },
  "Brunelleschi’s Dome": {
    "photo": "brunelleschis-dome",
    "file": "Cupola di santa maria del fiore dal campanile di giotto, 01.JPG",
    "author": "sailko",
    "license": "CC BY 2.5",
    "ticket": "https://tickets.duomo.firenze.it/en/products/tickets/3006"
  },
  "Florence Cathedral Museum": {
    "photo": "florence-cathedral-museum",
    "file": "Dommuseum Florenz (Museo dell'Opera del Duomo).jpg",
    "author": "Ricardalovesmonuments",
    "license": "CC BY-SA 4.0",
    "ticket": "https://tickets.duomo.firenze.it/en/products/tickets/3006"
  },
  "Ponte Vecchio": {
    "photo": "ponte-vecchio",
    "file": "Ponte Vecchio from Ponte alle Grazie.jpg",
    "author": "Ingo Mehling",
    "license": "CC BY-SA 4.0"
  },
  "Uffizi Gallery": {
    "photo": "uffizi-gallery",
    "file": "Florence, Italy - panoramio (125).jpg",
    "author": "Arek N.",
    "license": "CC BY-SA 3.0",
    "ticket": "https://www.uffizi.it/en/tickets"
  },
  "Medici Chapels": {
    "photo": "medici-chapels",
    "file": "Medici Chapel Interior.jpg",
    "author": "Giulio09445",
    "license": "CC BY-SA 4.0",
    "ticket": "https://bargellomusei.it/en/tickets/cappelle-medicee/"
  },
  "Accademia Gallery": {
    "photo": "accademia-gallery",
    "file": "David at the Galleria dell'Accademia (61351).jpg",
    "author": "Rhododendrites",
    "license": "CC BY-SA 4.0",
    "ticket": "https://www.galleriaaccademiafirenze.it/en/tickets/"
  },
  "Piazzale Michelangelo": {
    "photo": "piazzale-michelangelo",
    "file": "Panorama di Firenze centro visto dal Piazzale Michelangelo.jpg",
    "author": "PROPOLI87",
    "license": "CC BY-SA 4.0"
  },
  "Siena": {
    "photo": "siena",
    "file": "Siena Cattedrale nuova Vista su la Piazza del Campo 2.jpg",
    "author": "Zairon",
    "license": "CC BY 4.0"
  },
  "San Gimignano": {
    "photo": "san-gimignano",
    "file": "1 Aerial pano san gimignano (2)a.jpg",
    "author": "Chensiyuan",
    "license": "CC BY-SA 4.0"
  },
  "Spanish Steps": {
    "photo": "spanish-steps",
    "file": "Piazza di Spagna (Rome) 0004.jpg",
    "author": "Arnaud 25",
    "license": "CC BY-SA 3.0"
  },
  "Pantheon": {
    "photo": "pantheon",
    "file": "Pantheon (Rome) - Right side and front.jpg",
    "author": "NikonZ7II",
    "license": "CC BY-SA 4.0",
    "ticket": "https://direzionemuseiroma.cultura.gov.it/en/pantheon/"
  },
  "Piazza Navona": {
    "photo": "piazza-navona",
    "file": "Piazza Navona (Rome) at night.jpg",
    "author": "NikonZ7II",
    "license": "CC BY-SA 4.0"
  },
  "Testaccio Market": {
    "photo": "testaccio-market",
    "file": "Testaccio - nuovo mercato P1040531.JPG",
    "author": "Lalupa",
    "license": "CC BY-SA 4.0"
  },
  "Ostiense Street Art": {
    "photo": "ostiense-street-art",
    "file": "V d Porto fluviale 49 - murale P1040746.JPG",
    "author": "Lalupa",
    "license": "CC BY-SA 4.0"
  },
  "Centrale Montemartini": {
    "photo": "centrale-montemartini",
    "file": "Montemartini - sala macchine 1030430.JPG",
    "author": "Lalupa",
    "license": "CC BY 2.5",
    "ticket": "https://www.centralemontemartini.org/en/informazioni_pratiche/biglietti"
  }
};
