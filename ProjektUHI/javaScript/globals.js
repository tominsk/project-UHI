let lang = "pl";

const temperaturaBazowa = 25;

let modyfikatorPogody = 0;
let seasonModifier = 0;
let currentSeason = "summer";
let windModifier = 0;

let turn = 0;

let miasto = [];

let liczbaParkowGlobal = 0;
let liczbaLasowGlobal = 0;
let liczbaWodyGlobal = 0;
let liczbaDrogGlobal = 0;
let liczbaBudynkowGlobal = 0;
let liczbaPrzemysluGlobal = 0;

let liczbaPrzegrzanychGlobal = 0;
let procentPrzegrzanych = 0;

let sredniaTemp = 0;
let minimalnaTemp = 0;
let maksymalnaTemp = 0;
let sredniaWysokosc = 0;

let lastDice = "-";

let currentWeather = "";
let currentWind = "";
const ROZMIAR_MIASTA = 20;
let selectedFields = [];
let historiaZmian = [];
let historiaPonowien = [];
let historiaMiasta = [];

const typyDzielnic = [

    "cityCenter",

    "residential",

    "industrial",

    "green",

    "business"
];