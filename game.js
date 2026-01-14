(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Game size (logical)
  const WIDTH = 900;
  const HEIGHT = 600;

  // Paddle settings
  const PADDLE_WIDTH = 12;
  const PADDLE_HEIGHT = 100;
  const PADDLE_PADDING = 20;
  const PLAYER_X = PADDLE_PADDING;
  const CPU_X = WIDTH - PADDLE_PADDING - PADDLE_WIDTH;
  const PADDLE_SPEED = 6; // keyboard speed
  const CPU_MAX_SPEED = 5; // AI max speed

  // Ball settings
  const BALL_RADIUS = 8;
  const BALL_SPEED_START = 5;
  const BALL_SPEED_INCREMENT = 0.5;
  const MAX_BALL_SPEED = 18;

  // State
  let player = { x: PLAYER_X, y: (HEIGHT - PADDLE_HEIGHT) / 2, vy: 0 };
  let cpu = { x: CPU_X, y: (HEIGHT - PADDLE_HEIGHT) / 2 };
  let ball = {
    x: WIDTH / 2,
    y: HEIGHT / 2,
    vx: BALL_SPEED_START,
    vy: 0,
    speed: BALL_SPEED_START,
  };
  let scores = { player: 0, cpu: 0 };
  let upPressed = false;
  let downPressed = false;
  let paused = false;

  // Responsive drawing: use logical size but scale CSS for pixel density
  function resizeCanvas() {
    const ratio = window.devicePixelRatio || 1;
    // Keep canvas aspect ratio and fit within window
    const maxWidth = Math.min(window.innerWidth - 40, WIDTH);
    const scale = maxWidth / WIDTH;
    canvas.style.width = WIDTH * scale + "px";
    canvas.style.height = HEIGHT * scale + "px";
    canvas.width = Math.round(WIDTH * ratio);
    canvas.height = Math.round(HEIGHT * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  // Reset ball to center, randomize direction toward last scorer side maybe
  function resetBall(toPlayer = null) {
    ball.x = WIDTH / 2;
    ball.y = HEIGHT / 2;
    ball.speed = BALL_SPEED_START;
    // randomize initial direction
    const angle = (Math.random() * Math.PI) / 4 - Math.PI / 8; // -22.5 to 22.5 deg
    const dir =
      toPlayer === "player"
        ? -1
        : toPlayer === "cpu"
        ? 1
        : Math.random() < 0.5
        ? -1
        : 1;
    ball.vx = dir * ball.speed * Math.cos(angle);
    ball.vy = ball.speed * Math.sin(angle);
  }

  resetBall();

  // Input: mouse moves left paddle
  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleY = HEIGHT / rect.height;
    const mouseY = (e.clientY - rect.top) * scaleY;
    player.y = mouseY - PADDLE_HEIGHT / 2;
    clampPlayer();
  });

  // Keyboard controls
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") upPressed = true;
    if (e.key === "ArrowDown") downPressed = true;
    if (e.code === "Space") {
      paused = !paused;
      e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowUp") upPressed = false;
    if (e.key === "ArrowDown") downPressed = false;
  });

  // Keep player paddle within bounds
  function clampPlayer() {
    if (player.y < 0) player.y = 0;
    if (player.y + PADDLE_HEIGHT > HEIGHT) player.y = HEIGHT - PADDLE_HEIGHT;
  }
  function clampCPU() {
    if (cpu.y < 0) cpu.y = 0;
    if (cpu.y + PADDLE_HEIGHT > HEIGHT) cpu.y = HEIGHT - PADDLE_HEIGHT;
  }

  // Collision detection ball-rect
  function circleRectCollision(cx, cy, r, rx, ry, rw, rh) {
    // Find closest point to circle within rectangle
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= r * r;
  }

  // Update loop
  function update() {
    if (paused) return;

    // Keyboard paddle movement
    if (upPressed) player.y -= PADDLE_SPEED;
    if (downPressed) player.y += PADDLE_SPEED;
    clampPlayer();

    // CPU AI: move towards ball with limited speed, add small deadzone to reduce jitter
    const targetY = ball.y - PADDLE_HEIGHT / 2;
    const diff = targetY - cpu.y;
    const deadzone = 6;
    if (Math.abs(diff) > deadzone) {
      cpu.y += Math.sign(diff) * Math.min(Math.abs(diff), CPU_MAX_SPEED);
      clampCPU();
    }

    // Ball movement
    ball.x += ball.vx;
    ball.y += ball.vy;

    // Top/bottom walls
    if (ball.y - BALL_RADIUS <= 0) {
      ball.y = BALL_RADIUS;
      ball.vy *= -1;
    } else if (ball.y + BALL_RADIUS >= HEIGHT) {
      ball.y = HEIGHT - BALL_RADIUS;
      ball.vy *= -1;
    }

    // Paddle collisions
    if (ball.vx < 0) {
      // moving left toward player
      if (
        circleRectCollision(
          ball.x,
          ball.y,
          BALL_RADIUS,
          player.x,
          player.y,
          PADDLE_WIDTH,
          PADDLE_HEIGHT
        )
      ) {
        // reflect
        ball.x = player.x + PADDLE_WIDTH + BALL_RADIUS; // prevent sticking
        reflectFromPaddle(player);
      }
    } else {
      // moving right toward cpu
      if (
        circleRectCollision(
          ball.x,
          ball.y,
          BALL_RADIUS,
          cpu.x,
          cpu.y,
          PADDLE_WIDTH,
          PADDLE_HEIGHT
        )
      ) {
        ball.x = cpu.x - BALL_RADIUS; // prevent sticking
        reflectFromPaddle(cpu);
      }
    }

    // Scoring
    if (ball.x + BALL_RADIUS < 0) {
      // CPU scores
      scores.cpu += 1;
      resetBall("cpu");
    } else if (ball.x - BALL_RADIUS > WIDTH) {
      // Player scores
      scores.player += 1;
      resetBall("player");
    }
  }

  function reflectFromPaddle(paddle) {
    // Determine where ball hit relative to paddle center (-1 top ... 1 bottom)
    const relY =
      (ball.y - (paddle.y + PADDLE_HEIGHT / 2)) / (PADDLE_HEIGHT / 2);
    // Max bounce angle ~ 75 degrees
    const maxAngle = (75 * Math.PI) / 180;
    const angle = relY * maxAngle;
    const dir = paddle === player ? 1 : -1; // if left paddle hit, ball goes right (dir=1)
    // Increase speed slightly
    ball.speed = Math.min(MAX_BALL_SPEED, ball.speed + BALL_SPEED_INCREMENT);
    ball.vx = dir * Math.abs(ball.speed * Math.cos(angle));
    ball.vy = ball.speed * Math.sin(angle);
    // Add a bit of paddle motion influence (if player moving using keys)
    if (paddle === player) {
      if (upPressed) ball.vy -= 1;
      if (downPressed) ball.vy += 1;
    }
  }

  // Drawing helpers
  function draw() {
    // Clear
    ctx.fillStyle = "#07131b";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Center dashed line
    ctx.strokeStyle = "#ffffff33";
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2, 0);
    ctx.lineTo(WIDTH / 2, HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    // Paddles
    ctx.fillStyle = "#dfefff";
    roundRect(ctx, player.x, player.y, PADDLE_WIDTH, PADDLE_HEIGHT, 4);
    roundRect(ctx, cpu.x, cpu.y, PADDLE_WIDTH, PADDLE_HEIGHT, 4);

    // Ball
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    // Scoreboard
    ctx.fillStyle = "#cfe8ff";
    ctx.font =
      '48px system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial';
    ctx.textAlign = "center";
    ctx.fillText(scores.player, WIDTH * 0.25, 60);
    ctx.fillText(scores.cpu, WIDTH * 0.75, 60);

    // Pause overlay
    if (paused) {
      ctx.fillStyle = "rgba(4,8,12,0.6)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = "#fff";
      ctx.font = '36px system-ui, -apple-system, "Segoe UI", Roboto';
      ctx.fillText("Paused", WIDTH / 2, HEIGHT / 2);
    }
  }

  // Utility: rounded rectangle
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }

  // Main loop
  let lastTime = 0;
  function loop(time) {
    const dt = time - lastTime;
    lastTime = time;
    // update at fixed-ish rate but allow animation frame speed
    update();
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Focus handling: click canvas to allow keyboard control
  canvas.addEventListener("click", () => {
    // no need to do anything special; provides instructions to users to click to focus
  });

  // Expose reset on double click (optional)
  canvas.addEventListener("dblclick", () => {
    scores.player = 0;
    scores.cpu = 0;
    resetBall();
  });

  // Initial message in console
  console.log(
    "Pong loaded. Use mouse or arrow keys to control left paddle. Space to pause."
  );
})();
