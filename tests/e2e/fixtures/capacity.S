.code16
.global _start
_start:
 xor %ax,%ax
 mov %ax,%ds
 mov %ax,%ss
 mov $0x7c00,%sp
 mov $packet,%si
 mov $0x4200,%ax
 int $0x13
 jc fail
 cmpw $0x4b57,0x8000
 jne fail
 mov $ok,%si
 jmp print
fail:
 mov $bad,%si
print:
 lodsb
 test %al,%al
 jz halt
 mov $0xe,%ah
 mov $7,%bx
 int $0x10
 jmp print
halt:
 hlt
 jmp halt
packet:
 .byte 16,0
 .word 1,0x8000,0
 .quad 268435455
ok: .asciz "128 GIB LAST SECTOR OK"
bad: .asciz "LAST SECTOR FAILED"
.org 510
.word 0xaa55
