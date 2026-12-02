# Crítica: reel-navidad

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   7    |    7    |   8   |  8   |  7  |

Evidencia: b0 ya tiene luces + «Su tienda ya» subiendo; todo el copy se lee en phone_p1; sync.py 7/7 golpes a ≤ 5.3 ms,
mezcla −14.0 LUFS / −1.3 dBTP; colores exactos, solo Poppins, logo sin tocar.

Worst three (most damaging first):
1. [b15-19, b21-25, b31-33] Escenas de lista cargadas arriba: contador + 2 líneas a 96 px ocupan y 300–850 y el
   tercio inferior de la zona segura queda vacío 2–3 s por escena → en el teléfono parece una lámina a medio hacer.
   FIX: texto de pieza a 108 px (S3, S4, S5, S7; S4 en 3 líneas), base 735; S6 se queda en 86 px por la tarjeta.
2. [b14] El 4 rueda hacia atrás 4→3→2→1 en 0.2 s: se lee como cuenta regresiva borrosa, dirección opuesta al feed.
   FIX: rueda circular 1-2-3-4-vacío; S3→S4 avanza 4→vacío→1 (todo sube, igual que el scroll y que la salida final).
3. [b35-39] Cierre: el botón (texto 48 px) pesa poco frente al titular de 100 px y el bloque queda alto.
   FIX: texto del botón 52 px, alto 120, bloque 50 px más abajo para centrarlo sobre el logo.

Checks failed: ninguno (ningún fundido, sin bordes, máx. 3.0 s sin evento nuevo, el corte de b6 abre con «¿Y»,
cierre quieto 1.7 s).
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    7    |   8   |  8   |  7  |

Aplicado de la ronda 1: texto de pieza a 108 px (S4 en 3 líneas), rueda 1-2-3-4 que siempre sube (4→1 en un paso),
botón con texto de 52 px y bloque de cierre centrado sobre el logo.
Medido: sync.py 7/7 a ≤ 5.3 ms; efectos 7–9 dB bajo la música alrededor de cada golpe (antes los whoosh quedaban
a −17 dB, casi inaudibles); banda 4–10 kHz +4 dB (campanitas con más brillo).

Worst three (most damaging first):
1. [b6, b34] Chequeo de píxeles: en 3.00–3.10 s y 17.37–17.47 s hay píxeles en x = 70 (el «¿» girando y la píldora
   naranja al crecer rebotan 2 px fuera de x 72). El brief exige x 72–930.
   FIX: el recorte global y el de la escena 1 pasan a ser exactamente la zona segura (sin margen de 4–6 px).
2. [b36-39] El cierre solo queda idéntico píxel a píxel desde 19.00 s (1.0 s): colas de resorte subpíxel siguen
   moviendo bordes. El brief pide ≥ 1.5 s quieto.
   FIX: resortes del cierre que se fijan en 1 al quedar a < 0.3 px (spS), handle y logo antes (17.55 / 17.65 s).
3. [b0] El cuadro 0 muestra la «e» de «está» asomando como una mancha suelta bajo la primera línea.
   FIX: pausa de 0.06 s entre líneas en la cascada de la escena 1 (se lee línea por línea).

Checks failed: zona segura (ver 1) y quietud del cierre (ver 2).
Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  9   |   8    |    8    |   9   |  8   |  8  |

Aplicado de la ronda 2: recorte exacto a x 72–930 / y 250–1490 (chequeo de píxeles: 0 cuadros fuera desde 3 s),
resortes del cierre que se fijan (cierre idéntico píxel a píxel desde 18.23 s: 1.77 s quieto), pausa entre líneas
en la escena 1. Hoja de 1 cuadro/s revisada a tamaño teléfono: «@lookstudio.ve» 48→56 px y botón 52→54 px.

Evidencia: hook b0 luces + «Su tienda ya» ya en movimiento, giro en b6 (luces fuera, «¿Y» ya visible en el corte);
read: todo el copy legible en phone_p1, texto mínimo 54 px; motion: cada entrada es un resorte con rebote, la rueda
siempre sube, el punto de «4.» se convierte en el botón; variety: cuatro ideas de movimiento en ocho escenas
(subida, pop, feed + contador, morph) más la tarjeta del flyer; la repetición 1→4 es la mecánica pedida;
brand: hex exactos, solo Poppins 400/500/600/700, logo sin estirar ni efectos, flyer sin alterar;
sync: 7/7 golpes a ≤ 5.3 ms, −14.0 LUFS / −1.3 dBTP.

Worst three (quedan, aceptados):
1. [b15-33] Bajo el texto de pieza queda vacío el ~40 % inferior de la zona segura: precio de dejar sitio a la
   tarjeta del flyer bajo un contador fijo. Cubierto en parte por la leyenda de Instagram.
2. [b26-29] La escena 6 muestra dos naranjas: el «3.» y el «4» propio del flyer del cliente (asset sin alterar).
3. Música verificada por medición (tempo, onsets, loudness, bandas), no por escucha.

Checks failed: ninguno.
Verdict: READY
