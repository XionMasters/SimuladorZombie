# Simulador de brote zombi

Simula un brote en un lugar real. Las calles salen de OpenStreetMap. Hay dos modos:

- **Historias** (se abre primero): de 100 a 600 vecinos durante varios días, con oficio, familia, pasado, secretos, armas y hambre. El programa cuenta por escrito lo que les pasó.
- **Multitud**: hasta 12.000 habitantes durante las primeras horas.

## Abrirlo

Doble clic en `iniciar.bat`. Necesita Python 3 (no hay que instalar nada más) y abre http://localhost:8130/historias.html.
Para cerrarlo, cerrá la ventana negra. Los mapas ya bajados quedan en `mapas/` y funcionan sin internet.

## Modo historias

- **Historias:** las que se van armando, ordenadas por interés. Abrir una pausa la simulación. Se pueden copiar o guardar todas en un archivo de texto.
- **Personas:** ficha con biografía, estado, lo que lleva encima, su secreto y sus vínculos. También se llega con un clic en el mapa.
- **Crónica:** los últimos 150 hechos importantes.
- **Frenar en momentos importantes:** baja la velocidad unos segundos y centra el mapa cuando pasa algo grave.
- **Sonido:** viento, grillos, música que se tensa cuando hay zombis cerca y efectos según lo que pasa. Se genera en el navegador, sin archivos de audio, y se apaga desde la barra.
- **Número de historia:** el mismo número con el mismo mapa y los mismos ajustes repite la misma historia.

Además de buscar comida, armas y refugio, hay escenas de convivencia: nacimientos, perros, guardias que fallan, rumores, una banda que saquea, reglas que se rompen, sospechas falsas, promesas, entierros. Se agregan en la lista `ESCENAS` de `historias.js`.

Cada hecho guarda qué lo causó. El narrador parte de un final fuerte y sigue esas causas hacia atrás: por eso una puerta cerrada el cuarto día puede venir de una deuda de hace dos años.

El resultado cambia mucho según el lugar y el número de historia: con 300 personas, 5 días y zombis en "Normal", en las pruebas llegaron al rescate entre 12 y 211. Con "Muchos" puede no quedar casi nadie. En las partidas de 8 días el ejército tira comida.

## Modo multitud: cómo decide cada persona

- **Carácter:** valentía, empatía, sociabilidad, prudencia y confianza, cada una con un valor propio.
- **Emociones:** miedo, duelo, culpa y sospecha. Cambian con lo que vive.
- **Creencia:** nadie sabe del brote al principio. Se entera al verlo, por un llamado, por alguien en la calle o por la alerta.
- **Decisión:** compara siete opciones (seguir con su día, huir, pelear, buscar a su familia, encerrarse, ir a un refugio, irse) y elige la que más pesa. La ficha de cada persona muestra esos pesos.
- **Memoria:** guarda hasta 40 recuerdos en primera persona.

De esas reglas salen rescates, grupos, mordidas ocultas, expulsiones (a veces injustas) y familiares abandonados.

## Límites

- Las decisiones salen de reglas y rasgos, no de un modelo de lenguaje. Los textos son plantillas.
- Los números están ajustados para que la simulación sea interesante. No predicen epidemias ni conductas reales.
- La población se estima por los edificios. Donde OpenStreetMap no tiene las casas dibujadas, el programa las inventa sobre las calles y lo avisa.
- Todos se mueven por las calles. Las barricadas no se rompen y las patrullas no se quedan sin munición.
- Multitud: hasta 12.000 habitantes y 1,5 km de radio. Historias: hasta 600 personas y 1 km.
- En el modo historias, los oficios, los secretos y las casas de cada familia son inventados. Los lugares que OpenStreetMap no tiene (comisaría, almacén, armería) se ubican al azar.
- Con muchas historias leídas vas a reconocer frases: son plantillas combinadas.

## Archivos

- `historias.js`: reglas del modo historias. `relatos.js`: el narrador. `sonido.js`: ambiente, música y efectos. `vista.js`, `historias.html`, `historias.css`: su pantalla.
- `motor.js`: reglas del modo multitud. Acá se ajusta el comportamiento (`pesos`, `atacar`, `morder`).
- `mapa.js`: convierte los datos de OpenStreetMap en calles y edificios.
- `app.js`, `index.html`, `estilo.css`: pantalla del modo multitud.
- `servidor.py`: servidor local y copia de mapas.
- `prueba.js` y `prueba_historias.js`: pruebas de los dos motores (`node prueba_historias.js`).

Datos del mapa © colaboradores de OpenStreetMap, licencia ODbL.
