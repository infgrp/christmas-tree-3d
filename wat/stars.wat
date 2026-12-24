;; 손으로 쓴 WebAssembly 텍스트: 밤하늘의 별자리를 뿌린다.
;; fill(n, seed) → 메모리 0번지부터 별마다 (x, y, z, 밝기) f32 네 개
(module
  (memory (export "memory") 2)
  (global $s (mut i32) (i32.const 1))

  ;; xorshift32, 0..1
  (func $rnd (result f32)
    (global.set $s (i32.xor (global.get $s) (i32.shl (global.get $s) (i32.const 13))))
    (global.set $s (i32.xor (global.get $s) (i32.shr_u (global.get $s) (i32.const 17))))
    (global.set $s (i32.xor (global.get $s) (i32.shl (global.get $s) (i32.const 5))))
    (f32.div (f32.convert_i32_u (i32.shr_u (global.get $s) (i32.const 8))) (f32.const 16777216)))

  (func $signed (result f32)
    (f32.sub (f32.mul (call $rnd) (f32.const 2)) (f32.const 1)))

  (func (export "fill") (param $n i32) (param $seed i32)
    (local $p i32) (local $x f32) (local $y f32) (local $z f32) (local $l f32)
    (global.set $s (local.get $seed))
    (block $done
      (loop $next
        (br_if $done (i32.eqz (local.get $n)))
        (local.set $x (call $signed))
        (local.set $y (call $rnd))
        (local.set $z (call $signed))
        (local.set $l (f32.sqrt (f32.add (f32.add
          (f32.mul (local.get $x) (local.get $x))
          (f32.mul (local.get $y) (local.get $y)))
          (f32.mul (local.get $z) (local.get $z)))))
        ;; 반구 밖이거나 너무 가운데면 다시 뽑는다
        (br_if $next (f32.gt (local.get $l) (f32.const 1)))
        (br_if $next (f32.lt (local.get $l) (f32.const 0.1)))
        (f32.store (local.get $p) (f32.div (local.get $x) (local.get $l)))
        (f32.store offset=4 (local.get $p) (f32.div (local.get $y) (local.get $l)))
        (f32.store offset=8 (local.get $p) (f32.div (local.get $z) (local.get $l)))
        ;; 어두운 별은 많고 밝은 별은 드물게
        (local.set $l (call $rnd))
        (local.set $l (f32.mul (local.get $l) (local.get $l)))
        (f32.store offset=12 (local.get $p) (f32.mul (local.get $l) (local.get $l)))
        (local.set $p (i32.add (local.get $p) (i32.const 16)))
        (local.set $n (i32.sub (local.get $n) (i32.const 1)))
        (br $next)))))
