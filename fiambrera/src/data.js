// Catálogo inicial de platos (inventado). Se puede editar desde el panel de cocina.
// [nombre, descripción, categoría, dieta, alérgenos, etiquetas, kcal]

const DISHES = [
  // Entrantes
  ['Ajoblanco malagueño con uvas', 'Crema fría de almendra y ajo, con uva moscatel y un hilo de AOVE.', 'entrante', 'vegano', 'frutos secos,gluten,sulfitos', 'malagueño', 220],
  ['Porra antequerana', 'La prima espesa del salmorejo, con huevo duro y virutas de jamón.', 'entrante', 'carne', 'gluten,huevo', 'malagueño', 310],
  ['Crema de calabaza asada y jengibre', 'Calabaza asada al horno, jengibre fresco y pipas tostadas.', 'entrante', 'vegano', '', 'sin gluten', 180],
  ['Ensalada malagueña', 'Patata cocida, bacalao desalado, naranja, cebolleta y aceitunas.', 'entrante', 'pescado', 'pescado', 'malagueño,sin gluten', 290],
  ['Hummus de garbanzo con crudités', 'Hummus casero con zanahoria, pepino y apio para mojar.', 'entrante', 'vegano', 'sesamo,apio', 'sin gluten', 240],
  ['Ensalada de quinoa, mango y aguacate', 'Quinoa tricolor, mango, aguacate, lima y cilantro.', 'entrante', 'vegano', '', 'sin gluten', 260],
  ['Gazpachuelo malagueño', 'Caldo de pescado ligado con mayonesa suave, gambas y patata.', 'entrante', 'pescado', 'pescado,marisco,huevo', 'malagueño', 270],
  ['Tomate de temporada con ventresca', 'Tomate aliñado, ventresca de atún, cebolla morada y orégano.', 'entrante', 'pescado', 'pescado', 'sin gluten', 230],
  ['Crema de puerros con picatostes', 'Puerro y patata, terminada con un toque de nata.', 'entrante', 'vegetariano', 'gluten,lactosa', '', 210],
  ['Burrata, rúcula y pesto', 'Burrata fresca, rúcula, tomate seco y pesto de albahaca.', 'entrante', 'vegetariano', 'lactosa,frutos secos', '', 320],
  ['Sopa de miso con tofu y wakame', 'Caldo dashi vegetal, miso blanco, tofu sedoso y cebolleta.', 'entrante', 'vegano', 'soja', '', 140],
  ['Salmorejo con huevo duro', 'Salmorejo cordobés bien espeso con huevo picado.', 'entrante', 'vegetariano', 'gluten,huevo', '', 260],

  // Principales · carne
  ['Carrillada ibérica al Pedro Ximénez', 'Guisada a fuego lento durante 6 horas, con puré de patata.', 'principal', 'carne', 'lactosa,sulfitos', '', 620],
  ['Pollo al limón con patatas panaderas', 'Muslo de pollo asado con limón, tomillo y patata panadera.', 'principal', 'carne', '', 'sin gluten', 560],
  ['Albóndigas en salsa de almendras', 'Albóndigas de ternera y cerdo con arroz blanco.', 'principal', 'carne', 'gluten,huevo,frutos secos', '', 640],
  ['Ternera guisada con verduras', 'Estofado de ternera con zanahoria, guisantes y patata.', 'principal', 'carne', 'apio,sulfitos', 'sin gluten', 590],
  ['Pollo tikka masala', 'Pollo marinado en yogur y especias, con arroz basmati.', 'principal', 'carne', 'lactosa', 'sin gluten', 610],
  ['Lomo a la mostaza con boniato', 'Lomo de cerdo en salsa de mostaza antigua y boniato asado.', 'principal', 'carne', 'mostaza,lactosa', 'sin gluten', 580],
  ['Pavo teriyaki con noodles', 'Tiras de pavo salteadas, noodles de trigo y verduras al wok.', 'principal', 'carne', 'soja,gluten,sesamo', '', 550],
  ['Lasaña boloñesa de la casa', 'Ragú de ternera cocinado 3 horas, bechamel y parmesano.', 'principal', 'carne', 'gluten,lactosa,huevo', '', 680],

  // Principales · pescado
  ['Salmón al horno con quinoa', 'Lomo de salmón, quinoa con verduras y espárragos trigueros.', 'principal', 'pescado', 'pescado', 'sin gluten', 540],
  ['Merluza en salsa verde', 'Merluza con almejas, perejil y patatas cocidas.', 'principal', 'pescado', 'pescado,marisco,gluten', '', 480],
  ['Fideuá de marisco con alioli', 'Fideo fino tostado en caldo de marisco, con alioli suave.', 'principal', 'pescado', 'gluten,marisco,pescado,huevo', '', 620],
  ['Atún encebollado', 'Atún guisado con cebolla pochada, laurel y un punto de vino fino.', 'principal', 'pescado', 'pescado,sulfitos', 'sin gluten,malagueño', 510],
  ['Bacalao confitado con pisto', 'Bacalao a baja temperatura sobre pisto de la huerta.', 'principal', 'pescado', 'pescado', 'sin gluten', 500],
  ['Arroz meloso de gambas y calamar', 'Arroz caldoso con sofrito de ñora, gambas y calamar.', 'principal', 'pescado', 'marisco,pescado,apio', 'sin gluten', 590],
  ['Poke de salmón y edamame', 'Arroz de sushi, salmón marinado, edamame, pepino y sésamo.', 'principal', 'pescado', 'pescado,soja,sesamo', '', 560],

  // Principales · vegetariano
  ['Berenjenas rellenas gratinadas', 'Rellenas de verduras y tomate, gratinadas con queso.', 'principal', 'vegetariano', 'lactosa,gluten', '', 470],
  ['Lasaña de espinacas y ricotta', 'Capas de pasta fresca, espinacas, ricotta y tomate.', 'principal', 'vegetariano', 'gluten,lactosa,huevo', '', 590],
  ['Tortilla de patata con ensalada', 'Tortilla jugosa con cebolla y ensalada verde de acompañamiento.', 'principal', 'vegetariano', 'huevo', 'sin gluten', 520],
  ['Risotto de setas y parmesano', 'Arroz carnaroli, boletus, champiñón y parmesano.', 'principal', 'vegetariano', 'lactosa', 'sin gluten', 560],
  ['Shakshuka con pan de pita', 'Huevos escalfados en salsa de tomate y pimiento especiada.', 'principal', 'vegetariano', 'huevo,gluten', 'picante', 480],
  ['Quesadillas de verduras asadas', 'Tortilla de trigo, verduras asadas, queso y pico de gallo.', 'principal', 'vegetariano', 'gluten,lactosa', '', 540],

  // Principales · vegano
  ['Curry de garbanzos y espinacas', 'Curry suave con leche de coco y arroz basmati.', 'principal', 'vegano', '', 'sin gluten', 520],
  ['Bowl de tofu teriyaki', 'Tofu crujiente, arroz integral, brócoli y zanahoria encurtida.', 'principal', 'vegano', 'soja,sesamo,gluten', '', 510],
  ['Hamburguesa de lentejas', 'Pan de espelta, hamburguesa de lentejas y boniato al horno.', 'principal', 'vegano', 'gluten,mostaza', '', 560],
  ['Lentejas estofadas con verduras', 'Lentejas pardinas con verduras y pimentón de la Vera.', 'principal', 'vegano', 'apio', 'sin gluten', 480],
  ['Chili sin carne', 'Alubias, soja texturizada, maíz y especias, con arroz.', 'principal', 'vegano', 'soja', 'picante,sin gluten', 530],
  ['Pad thai de verduras', 'Fideos de arroz, verduras, tamarindo y cacahuete tostado.', 'principal', 'vegano', 'frutos secos,soja', 'sin gluten', 570],

  // Postres
  ['Arroz con leche y canela', 'Receta de la abuela, cremoso y con piel de limón.', 'postre', 'vegetariano', 'lactosa', 'sin gluten', 260],
  ['Fruta de temporada troceada', 'Lo mejor del mercado esta semana, listo para comer.', 'postre', 'vegano', '', 'sin gluten', 90],
  ['Yogur griego con miel de caña', 'Yogur cremoso con miel de caña de Frigiliana y nueces.', 'postre', 'vegetariano', 'lactosa,frutos secos', 'malagueño', 210],
  ['Tarta de queso al horno', 'Tarta de queso cremosa, poco cuajada en el centro.', 'postre', 'vegetariano', 'lactosa,huevo,gluten', '', 380],
  ['Mousse de chocolate y aguacate', 'Chocolate negro 70% y aguacate. Nadie nota el aguacate.', 'postre', 'vegano', '', 'sin gluten', 240],
  ['Natillas caseras', 'Natillas de vainilla con galleta y canela.', 'postre', 'vegetariano', 'lactosa,huevo,gluten', '', 250],
  ['Pudding de chía, coco y mango', 'Chía hidratada en leche de coco con mango fresco.', 'postre', 'vegano', '', 'sin gluten', 220],
  ['Bizcocho de naranja y aceite', 'Bizcocho esponjoso de naranja con AOVE.', 'postre', 'vegetariano', 'gluten,huevo', '', 300],
];

const FIRST = ['Lucía', 'Pablo', 'Marta', 'Javier', 'Carmen', 'Álvaro', 'Elena', 'Sergio', 'Laura', 'David', 'Paula', 'Hugo', 'Irene', 'Daniel', 'Nerea', 'Adrián', 'Sara', 'Rubén', 'Claudia', 'Iván', 'Alba', 'Mario', 'Noelia', 'Raúl', 'Inés', 'Diego', 'Rocío', 'Jorge', 'Andrea', 'Víctor', 'Celia', 'Manuel', 'Julia', 'Óscar', 'Lorena', 'Antonio', 'Belén', 'Fernando', 'Cristina', 'Marcos'];
const LAST = ['García', 'Moreno', 'Ruiz', 'Jiménez', 'Romero', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Serrano', 'Blanco', 'Molina', 'Morales', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Núñez', 'Iglesias', 'Medina', 'Garrido', 'Cortés', 'Castillo', 'Santos', 'Lozano'];

module.exports = { DISHES, FIRST, LAST };
