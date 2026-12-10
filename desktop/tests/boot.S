.code16
.global _start
_start:
    xorw %ax, %ax
    movw %ax, %ds
    movw $0x3fb, %dx
    movb $0x80, %al
    outb %al, %dx
    movw $0x3f8, %dx
    movb $1, %al
    outb %al, %dx
    incw %dx
    xorb %al, %al
    outb %al, %dx
    movw $0x3fb, %dx
    movb $3, %al
    outb %al, %dx
    movw $message, %si
next:
    lodsb
    testb %al, %al
    jz shutdown
    movb %al, %bl
    movw $0x3fd, %dx
wait:
    inb %dx, %al
    testb $0x20, %al
    jz wait
    movw $0x3f8, %dx
    movb %bl, %al
    outb %al, %dx
    jmp next
shutdown:
    movw $0x604, %dx
    movw $0x2000, %ax
    outw %ax, %dx
hang:
    hlt
    jmp hang
message: .asciz "WEBCORE NATIVE BIOS BOOT OK\r\n"
.org 510
.word 0xaa55
