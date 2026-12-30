# Simulador de brote zombi

Un brote zombi en el mapa real de tu barrio, contado como historias. Cada vecino tiene oficio, familia, carácter, pasado y secretos, y decide por su cuenta. Vos mirás qué hacen y leés lo que les pasó.

Funciona en tu computadora, es gratis y no usa modelos de lenguaje: todo sale de reglas.

![El mapa de San Antonio de Areco con las casas ocupadas y los zombis en las calles. Al costado, el relato “Lo que Pedro le hizo a Iván”.](docs/captura.png)

*San Antonio de Areco, al tercer día. En azul, las casas con gente. Los rombos rojos son zombis.*

> **Antes de todo esto:** Micaela dejó afuera de un negocio a Abril hace tres años.
>
> **El segundo día.** Abril y otras 3 personas golpean la puerta de Micaela y piden entrar. “Sigan caminando, por favor”, dice Micaela sin abrir. Le pesaba todavía que Micaela había dejado afuera de un negocio a Abril. Mirta se transforma, sin nadie cerca, en Calle 9.
>
> **El tercer día.** Al mediodía, Abril mata a Micaela en su refugio.

*Fragmento de un relato escrito por el programa. Mirta era la hija de Abril.*

## Dos modos

- **Historias** (se abre primero): de 100 a 600 vecinos durante 3, 5 u 8 días, hasta que llega el rescate. Buscan comida, armas y remedios, esconden mordidas, traicionan, perdonan y se vengan. El programa lo cuenta por escrito.
- **Multitud**: hasta 12.000 habitantes durante las primeras horas del brote.

Las calles y los edificios salen de OpenStreetMap: podés buscar cualquier ciudad, barrio o pueblo.

## Cómo usarlo

Necesitás [Python 3](https://www.python.org/downloads/) (probado con 3.11) y un navegador. No hay que instalar nada más.

1. Bajá el proyecto con **Code → Download ZIP** y descomprimilo, o clonalo:

   ```
   git clone https://github.com/XionMasters/SimuladorZombie.git
   ```

2. En Windows, hacé doble clic en `iniciar.bat`. En otros sistemas, abrí una terminal en la carpeta y ejecutá:

   ```
   python3 servidor.py
   ```

3. Se abre http://localhost:8130/historias.html. Elegí un lugar y apretá **Empezar**.

Para cerrarlo, cerrá la ventana del servidor. La primera vez que abrís un lugar hace falta internet; después el mapa queda guardado en `mapas/`. También hay una ciudad inventada que no necesita conexión.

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

## Se aceptan ideas y ayuda

No hace falta saber programar: una situación que te gustaría ver o una frase mejor ya suman.

- [Contar una idea](https://github.com/XionMasters/SimuladorZombie/issues/new?template=idea.yml)
- [Avisar de un error](https://github.com/XionMasters/SimuladorZombie/issues/new?template=error.yml)
- [Ver las ideas abiertas](https://github.com/XionMasters/SimuladorZombie/issues)
- [Guía para participar](CONTRIBUTING.md), con un ejemplo para agregar tu propia situación

## Límites

- Las decisiones salen de reglas y rasgos, no de un modelo de lenguaje. Los textos son plantillas.
- Los números están ajustados para que la simulación sea interesante. No predicen epidemias ni conductas reales.
- La población se estima por los edificios. Donde OpenStreetMap no tiene las casas dibujadas, el programa las inventa sobre las calles y lo avisa.
- Todos se mueven por las calles. Las barricadas no se rompen y las patrullas no se quedan sin munición.
- Multitud: hasta 12.000 habitantes y 1,5 km de radio. Historias: hasta 600 personas y 1 km.
- En el modo historias, los oficios, los secretos y las casas de cada familia son inventados. Los lugares que OpenStreetMap no tiene (comisaría, almacén, armería) se ubican al azar.
- Con muchas historias leídas vas a reconocer frases: son plantillas combinadas.

## Archivos

Es JavaScript sin bibliotecas y un servidor chico en Python. Las pruebas usan Node.js.

- `historias.js`: reglas del modo historias. `relatos.js`: el narrador. `sonido.js`: ambiente, música y efectos. `vista.js`, `historias.html`, `historias.css`: su pantalla.
- `motor.js`: reglas del modo multitud. Acá se ajusta el comportamiento (`pesos`, `atacar`, `morder`).
- `mapa.js`: convierte los datos de OpenStreetMap en calles y edificios.
- `app.js`, `index.html`, `estilo.css`: pantalla del modo multitud.
- `servidor.py`: servidor local y copia de mapas.
- `prueba.js` y `prueba_historias.js`: pruebas de los dos motores (`node prueba_historias.js`).

## Licencia

El código se publica con [licencia MIT](LICENSE): podés usarlo y modificarlo si conservás el aviso de autoría.

Los datos del mapa no son parte del código: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL.
